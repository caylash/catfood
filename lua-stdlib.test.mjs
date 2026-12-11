import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { analyzeLua, completionSymbols } from './src/lua-intelligence.mjs';

// Pass a standalone LuaJIT executable. This test only runs fixed Lua code locally.
const executable=process.argv[2];
assert(executable,'Usage: node lua-stdlib.test.mjs <luajit executable>');
const analysis=analyzeLua('');
const checks=[],bundledChecks=[];
const bundledModules=new Set(['json','utf8','text','array','number','object','minecraft','color','stats','csv','duration','grid','fmt']);
const apiDocs=readFileSync(new URL('./native/payload/API.md',import.meta.url),'utf8');
for(const {symbol} of completionSymbols(analysis,0)){
    if(['mc','catfood','task','snapshot','http','socket','fs','config','packets','registry','sound','data','input','compression','events','require'].includes(symbol.name))continue; // Runtime bindings and debugger-only modules are checked separately.
    const target=bundledModules.has(symbol.name)?bundledChecks:checks;
    if(symbol.kind==='module'){
        target.push([symbol.name,'table']);
        for(const member of symbol.members.values()){
            target.push([member.name,member.kind==='function'?'function':member.type]);
            if(bundledModules.has(symbol.name))assert(apiDocs.includes('`'+member.name+(member.kind==='function'?'(':'`')),`Missing API documentation for ${member.name}`);
        }
    }else target.push([symbol.name,symbol.kind==='function'?'function':symbol.type]);
}
const typeChecks=entries=>entries.map(([name,kind])=>`assert(type(${name}) == '${kind}', '${name} has unexpected type')`).join('\n');
const source=typeChecks(checks)+`
assert(math.atan2(1, 1) == math.pi / 4)
assert(string.rep('a', 3, '-') == 'a-a-a')
assert(table.concat(table.move({'a', 'b'}, 1, 2, 1, {})) == 'ab')
assert(table.getn({1, 2, 3}) == 3)
assert(table.foreach({a=1}, function(k,v) return k..v end) == 'a1')
assert(table.foreachi({'a'}, function(i,v) return i..v end) == '1a')
local co = coroutine.create(function() return 42 end)
local ok, result = coroutine.resume(co)
assert(ok and result == 42 and coroutine.status(co) == 'dead')
print('Standalone standard library checks passed')`;
const output=execFileSync(executable,['-'],{input:source,encoding:'utf8',timeout:10000});
assert(output.includes('Standalone standard library checks passed'));
console.log(`${checks.length} reference entries verified against standalone LuaJIT`);
execFileSync(executable,['-'],{input:`mc = {}; dofile('native/payload/bootstrap.lua')\n${typeChecks(bundledChecks)}`,stdio:['pipe','inherit','inherit'],timeout:10000});
console.log(`${bundledChecks.length} bundled reference entries verified against standalone LuaJIT`);
execFileSync(executable,['lua-helpers.test.lua'],{stdio:'inherit',timeout:10000});

execFileSync(executable,['recipe-planner.test.lua'],{stdio:'inherit',timeout:10000});
execFileSync(executable,['world-events.test.lua'],{stdio:'inherit',timeout:10000});
execFileSync(executable,['player-state-events.test.lua'],{stdio:'inherit',timeout:10000});
execFileSync(executable,['scoreboard-roster-events.test.lua'],{stdio:'inherit',timeout:10000});
execFileSync(executable,['environment-target-events.test.lua'],{stdio:'inherit',timeout:10000});
execFileSync(executable,['nearby-entity-events.test.lua'],{stdio:'inherit',timeout:10000});
execFileSync(executable,['events-management-gc.test.lua'],{stdio:'inherit',timeout:10000});
