const assert = require('node:assert/strict');

async function checkRuntime(runtime) {
    async function good(source, expected) {
        const result = await runtime.execute(source);
        assert(result.ok, result.output || result.error);
        if (expected !== undefined) assert.equal(result.output.trim(), expected);
        return result;
    }
    async function bad(source, expected) {
        const result = await runtime.execute(source);
        assert.equal(result.ok, false, source);
        assert(result.output.includes(expected), result.output);
        await good('print(2+2)', '4'); // The next execution must still work.
    }
    await good('assert(catfood.api_version==78); assert(catfood.has("mc.position")); assert(not catfood.has("mc.does_not_exist")); assert(#catfood.functions()>=18)');
    await bad('catfood.after(0,function() end)', 'persistent callbacks require Execute');
    await bad('catfood.every(0.1,function() end)', 'persistent callbacks require Execute');
    await bad('task.spawn(function() end)', 'requires managed Execute');
    await bad('task.delay(0,function() end)', 'requires managed Execute');
    await bad('task.wait()', 'requires the main task');
    await bad('task.cancel(coroutine.create(function() end))', 'requires managed Execute');
    await bad('catfood.on_mouse(2,function() end)', 'mouse callbacks require a managed Minecraft script');
    await bad('catfood.on_world_join(function() end)', 'persistent callbacks require Execute');
    await bad('catfood.on_world_leave(function() end)', 'persistent callbacks require Execute');
    await good('assert(catfood.has("mc.inventory")); assert(catfood.has("mc.player")); assert(type(catfood.functions("ignored"))=="table")');
    await good('assert(os.difftime(os.time({year=2025,month=1,day=2,hour=12}), os.time({year=2025,month=1,day=1,hour=12}))==86400); assert(type(os.date("%Y"))=="string"); assert(type(os.clock())=="number")');
    await good('for _,key in ipairs({"execute","exit","getenv","remove","rename","setlocale","tmpname"}) do assert(os[key]==nil,key) end; assert(io==nil and debug==nil and package==nil and type(require)=="function" and jit==nil and ffi==nil and loadfile==nil and dofile==nil)');
    await good('assert(require("http")==http and require("socket")==socket and catfood.has("http.get") and catfood.has("socket.tcp"));assert(not pcall(require,"io") and not pcall(require,"ffi"));assert(__catfood_network==nil)');
    await bad('http.get("http://127.0.0.1/")','network I/O requires managed Execute');
    await good('assert(bit.band(7,3)==3); assert(bit.bor(1,2)==3); assert(bit.bxor(7,3)==4); assert(bit.lshift(1,4)==16); assert(bit.rshift(16,4)==1); assert(bit.tohex(255)=="000000ff")');
    await good('assert(loadstring("return 42")()==42); assert(load("return result",nil,"t",{result=7})()==7); local fn,err=loadstring(string.dump(function() return 1 end)); assert(fn==nil and type(err)=="string")');
    await good('for _,message in ipairs({"",string.rep("x",101),"line1\\nline2",string.char(255)}) do local ok=pcall(mc.chat,message); assert(not ok) end');
    await good('local ok,a,b,c=pcall(function() return 1,nil,3 end); assert(ok and a==1 and b==nil and c==3); local ok2,err=xpcall(function() error("test") end,function(e) return "caught:"..e end); assert(not ok2 and err:find("caught:"))');
    await good('local co=coroutine.create(function() coroutine.yield(1); return 2 end); local ok,a=coroutine.resume(co); assert(ok and a==1); local ok2,b=coroutine.resume(co); assert(ok2 and b==2)');
    await bad('local function fail() error("nested failure") end; local function parent() fail() end; parent()', 'stack traceback:');
    await bad('error({reason="non-string"})', 'non-string error');
    await bad('tostring=function() return {} end; print(1)', 'tostring must return a string');
    await bad('while true do end', 'execution limit');
    await bad('while true do pcall(function() while true do end end) end', 'execution limit');
    await bad('local co=coroutine.create(function() while true do end end); coroutine.resume(co)', 'execution limit');
    await bad('local co=coroutine.wrap(function() while true do end end); co()', 'execution limit');
    await bad('local value=string.rep("x",16*1024*1024)', 'memory');
    const output = await good('print(string.rep("x",100000))');
    assert(output.output.includes('output truncated at 64 KiB'));
    assert(Buffer.byteLength(output.output) <= 64 * 1024);
    console.log('Runtime libraries, limits, traceback, memory, and recovery checks passed');
}
module.exports = { checkRuntime };
