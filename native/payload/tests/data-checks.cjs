const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const literal=value=>'"'+[...Buffer.from(value)].map(byte=>'\\'+String(byte).padStart(3,'0')).join('')+'"';
async function checkData(runtime){
    let count=0;
    const good=async source=>{const result=await runtime.execute(source);assert(result.ok,result.output);count++;};
    await good(`assert(require('data')==data and catfood.has('data.hash'));assert(data.base64_encode('')=='' and data.base64_decode('')=='');assert(data.hex_encode('')=='' and data.hex_decode('')=='');assert(data.url_encode('')=='' and data.url_decode('')=='')`);
    for(const input of [Buffer.alloc(0),Buffer.from('f'),Buffer.from('fo'),Buffer.from('foo'),Buffer.from('foob'),Buffer.from('fooba'),Buffer.from('foobar'),Buffer.from('🐈\0binary\r\n'),Buffer.from(Array.from({length:256},(_,i)=>i))]){
        const source=literal(input),hex=input.toString('hex'),base64=input.toString('base64'),url=[...input].map(b=>/^[A-Za-z0-9_.~-]$/.test(String.fromCharCode(b))?String.fromCharCode(b):'%'+b.toString(16).toUpperCase().padStart(2,'0')).join('');
        await good(`local v=${source};assert(data.hex_encode(v)=='${hex}');assert(data.hex_decode('${hex}')==v and data.hex_decode('${hex.toUpperCase()}')==v);assert(data.base64_encode(v)=='${base64}' and data.base64_decode('${base64}')==v);local safe='${base64.replaceAll('+','-').replaceAll('/','_')}';assert(data.base64_encode(v,true)==safe and data.base64_decode(safe,true)==v);assert(data.url_encode(v)=='${url}' and data.url_decode('${url}')==v)`);
        for(const algorithm of ['sha256','sha512','sha1','md5'])await good(`assert(data.hash('${algorithm}',${source})=='${crypto.createHash(algorithm).update(input).digest('hex')}');assert(data.hex_encode(assert(data.hash('${algorithm}',${source},true)))=='${crypto.createHash(algorithm).update(input).digest('hex')}')`);
        for(const algorithm of ['sha256','sha512'])for(const key of [Buffer.alloc(0),Buffer.from('key\0🐈'),Buffer.alloc(200,0xaa)]){
            const expected=crypto.createHmac(algorithm,key).update(input).digest('hex');
            await good(`assert(data.hmac('${algorithm}',${literal(key)},${source})=='${expected}');assert(data.hex_encode(assert(data.hmac('${algorithm}',${literal(key)},${source},true)))=='${expected}')`);
        }
    }
    await good(String.raw`for _,value in ipairs({'A','AA','AAA','====','A===','AA=A','AA==AA==','AB==','AAB=','AA==\n','AA== ','AA@=','!!!!'}) do assert(not pcall(data.base64_decode,value),value) end;assert(not pcall(data.base64_decode,'/w==',true));assert(not pcall(data.base64_decode,'_w=='));assert(not pcall(data.base64_encode,'x','yes'));assert(not pcall(data.hex_decode,'0'));assert(not pcall(data.hex_decode,'gg'));assert(not pcall(data.hex_decode,'0x00'));for _,v in ipairs({'%','%0','%gg','%0+'}) do assert(not pcall(data.url_decode,v)) end;assert(data.url_decode('a+b%20c')=='a+b c')`);
    await good(`for _,f in ipairs({function()data.hash('sha256',{})end,function()data.hash('sha256',1)end,function()data.hash('SHA256','x')end,function()data.hash('sha256\\0','x')end,function()data.hmac('md5','key','data')end,function()data.random_bytes(-1)end,function()data.random_bytes(65537)end,function()data.random_bytes(1.5)end,function()data.random_bytes(0/0)end,function()data.random_bytes('1')end})do assert(not pcall(f))end;local a=assert(data.random_bytes(256));local b=assert(data.random_bytes(256));assert(#a==256 and #b==256 and a~=b);assert(data.random_bytes(0)=='');assert(#assert(data.random_bytes(65536))==65536)`);
    await good(`local v=string.rep('a',1048576);assert(data.hash('sha256',v)=='${crypto.createHash('sha256').update(Buffer.alloc(1048576,97)).digest('hex')}');assert(not pcall(data.hash,'sha256',v..'a'));assert(not pcall(data.hex_encode,v..'a'));assert(not pcall(data.base64_encode,v..'a'));assert(not pcall(data.url_encode,v..'a'))`);
    await good(`assert(#data.url_encode(string.rep(string.char(0),1048576))==3145728)`);
    await good(`local encoded=data.url_encode(string.rep(string.char(0),1048576));assert(#data.url_decode(encoded)==1048576)`);
    await good(`assert(not pcall(data.url_decode,string.rep('a',1048577)))`);
    await good(`assert(#data.base64_decode(string.rep('AAAA',349525)..'AA==')==1048576)`);
    await good(`assert(not pcall(data.base64_decode,string.rep('AAAA',349526)))`);
    await good(`assert(#data.hex_decode(string.rep('00',1048576))==1048576)`);
    await good(`assert(not pcall(data.hex_decode,string.rep('00',1048577)))`);
    await good(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../../../examples/data-utilities.lua'),'utf8'));
    console.log(count+' binary codec, hash, HMAC, random and bounds checks passed');
}
module.exports={checkData};
