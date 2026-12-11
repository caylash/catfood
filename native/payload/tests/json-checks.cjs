const assert = require('node:assert/strict');

async function checkJson(runtime) {
    const luaQuote=text=>'"'+[...Buffer.from(text)].map(byte=>'\\'+String(byte).padStart(3,'0')).join('')+'"';
    const cases = [null, true, false, 0, -12.5, 1e20, '', 'hello\n"world"\\', '🐈 café', [], {}, [null,false,3], {a:1,b:[2,null],nested:{ok:true}}];
    for(const value of cases){
        const text=JSON.stringify(value);
        const source='local value=json.decode('+luaQuote(text)+'); print(json.encode(value))';
        const response=await runtime.execute(source);
        assert(response.ok,response.output);
        assert.deepEqual(JSON.parse(response.output),value);
    }
    const escapes=await runtime.execute('local value=json.decode([["\\uD83D\\uDC08\\u00e9\\u0000"]]); assert(value=="🐈é"..string.char(0)); assert(json.encode(json.array())=="[]"); assert(json.encode({})=="{}")');
    assert(escapes.ok,escapes.output);
    const depth=await runtime.execute('local encoded=string.rep("[",64).."0"..string.rep("]",64); assert(json.encode(json.decode(encoded))==encoded)');
    assert(depth.ok,depth.output);
    for(const text of ['', '01', '-01', '1.', '1e', '1e999', '[1,]', '{"a":1,}', '{"a":1,"a":2}', '"\\q"', '"\\uD800"', '"\\uDC00"', '"a\nb"', 'true false', '[', '{"a" 1}', '\u000btrue']){
        const response=await runtime.execute('local ok=pcall(json.decode,'+luaQuote(text)+'); assert(not ok)');
        assert(response.ok,'Accepted malformed JSON: '+JSON.stringify(text)+' '+response.output);
    }
    for(const source of [
        'local t={};t.self=t;json.encode(t)',
        'json.encode({[1]=1,[3]=3})',
        'json.encode({[1]=1,name="mixed"})',
        'json.encode(0/0)', 'json.encode(math.huge)', 'json.encode(function() end)',
        'json.encode(string.char(255))', 'json.decode(string.char(34,255,34))',
        'json.decode(string.rep("[",65).."0"..string.rep("]",65))'
    ]){
        const response=await runtime.execute(source);
        assert.equal(response.ok,false,source);
    }
    const snapshot=await runtime.execute('local p=mc.player(); if p then assert(p.name==mc.player_name()); assert(p.position.x==12.5); assert(type(json.encode(p))=="string") else assert(not mc.in_world()) end');
    assert(snapshot.ok,snapshot.output);
    console.log('JSON encoding, decoding, Unicode, malformed input, and player snapshot checks passed');
}
module.exports={checkJson};
