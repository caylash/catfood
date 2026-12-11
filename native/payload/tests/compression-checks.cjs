const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
const oracle=path.join(__dirname,'compression-oracle.py');
const reference=request=>JSON.parse(execFileSync('python',[oracle],{input:JSON.stringify(request),encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024}));
const decode=base64=>`data.base64_decode('${base64}')`;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkCompression(runtime){
    let passed=0,serial=0;
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output);passed++;return run;};
    await good(`local c=require('compression');assert(c==compression and type(c.compress)=='function' and type(c.decompress)=='function');assert(catfood.has('compression.compress') and catfood.has('compression.decompress') and not catfood.has('compression.missing'));assert(__catfood_compression==nil)`);
    const vectors=reference({action:'vectors'}),frames=[];
    for(const vector of vectors.vectors){
        const {algorithm}=vector;
        await good(`local restored,err=compression.decompress(${decode(vector.frame)},'${algorithm}');assert(restored==${decode(vector.data)},err)`);
        const run=await good(`local packed,err=compression.compress(${decode(vector.data)},'${algorithm}');assert(packed,err);assert(compression.decompress(packed,'${algorithm}')==${decode(vector.data)});print(data.base64_encode(packed))`);
        frames.push({algorithm,frame:run.output.trim()});
    }
    const restored=reference({action:'decode',frames});
    restored.forEach((value,i)=>{const data=Buffer.from(vectors.vectors[i].data,'base64');assert.equal(value.size,data.length);assert.equal(value.sha256,crypto.createHash('sha256').update(data).digest('hex'));});passed++;
    for(const vector of vectors.bad)await good(`local result,err=compression.decompress(${decode(vector.frame)},'${vector.algorithm}');assert(result==nil and type(err)=='string');assert(compression.decompress(assert(compression.compress('recovered','zstd')),'zstd')=='recovered')`);
    for(const algorithm of ['lz4','zstd']){
        await good(`for _,value in ipairs({'', 'x',string.char(0,1,2,3),string.char(80,42,77,24,0,0,0,0)})do local a,b=compression.decompress(value,'${algorithm}');assert(a==nil and type(b)=='string')end`);
        await good(`local packed=assert(compression.compress('hello binary'..string.char(0,255),'${algorithm}'));for i=0,#packed-1 do local a,b=compression.decompress(packed:sub(1,i),'${algorithm}');assert(a==nil and type(b)=='string')end;for _,suffix in ipairs({string.char(0),'junk',packed})do local a,b=compression.decompress(packed..suffix,'${algorithm}');assert(a==nil and type(b)=='string')end;local changed=packed:sub(1,-2)..string.char(bit.bxor(packed:byte(-1),1));assert(compression.decompress(changed,'${algorithm}')==nil);assert(compression.decompress(packed,'${algorithm==='lz4'?'zstd':'lz4'}')==nil)`);
        await good(`for _,args in ipairs({{false,'${algorithm}'},{1,'${algorithm}'},{}, {'x',false},{'x',1},{'x',''}, {'x','gzip'}, {'x','${algorithm.toUpperCase()}'},{'x','${algorithm}'..string.char(0)}})do for _,fn in ipairs({compression.compress,compression.decompress})do local ok,a,b=pcall(fn,args[1],args[2]);assert(ok and a==nil and type(b)=='string')end end;assert(compression.compress(string.rep('x',1048577),'${algorithm}')==nil);assert(compression.decompress(string.rep('x',1114113),'${algorithm}')==nil)`);
        await good(`local value=string.rep('x',1048576);local frame,problem=compression.compress(value,'${algorithm}');assert(frame,problem);local result,err=compression.decompress(frame,'${algorithm}');assert(result==value,err);value=nil;result=nil;collectgarbage('collect')`);
    }
    await good(`local random=assert(data.random_bytes(65536));local value=string.rep(random,16);local frame,err=compression.compress(value,'lz4');assert(frame,err);assert(#frame>1048576 and #frame<=1114112);local original,problem=compression.decompress(frame,'lz4');assert(original==value,problem)`);
    await good(`collectgarbage('collect');local before=collectgarbage('count');for i=1,40 do local packed=assert(compression.compress('cleanup','zstd'));assert(compression.decompress(packed:sub(1,-2),'zstd')==nil)end;collectgarbage('collect');assert(collectgarbage('count')<before+128)`);
    const finish=async(run,expected='finished')=>{let last=run,output=run.output||'';const deadline=Date.now()+8000;while(last.running&&Date.now()<deadline){for(const event of await runtime.poll())if(event.id===run.id){last=event;output+=event.output;}if(last.running)await delay(10);}assert.equal(last.state,expected,output);assert.equal(last.profile.memoryBytes,0);assert(last.profile.peakMemoryBytes<=last.profile.memoryLimitBytes);return {...last,output};};
    const start=(source,memoryLimitMb=8)=>runtime.start({documentId:'compression-'+(++serial),name:'Compression test',source,memoryLimitMb});
    const guard=await finish(await start(`local value=string.rep('y',524288);local fill={};for i=1,20 do fill[i]=string.rep(string.char(i),65536)end;local packed,err=compression.compress(value,'zstd');assert(packed==nil and type(err)=='string');fill=nil;value=nil;collectgarbage('collect');assert(compression.decompress(assert(compression.compress('recovered','zstd')),'zstd')=='recovered')`,4));assert(guard.profile.allocationDenials>0);passed++;
    const profile=await finish(await start(`local frame=assert(compression.compress(string.rep('x',524288),'zstd'));assert(#assert(compression.decompress(frame,'zstd'))==524288)`));assert(profile.profile.peakMemoryBytes>1500000);passed++;
    const active=await start(`catfood.every(.02,function()local frame=assert(compression.compress(string.rep('x',65536),'lz4'));assert(compression.decompress(frame,'lz4'))end);task.wait(60)`);await delay(60);await runtime.stop('compression-'+serial);await finish(active,'stopped');passed++;
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/compression.lua'),'utf8'));
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));await good(`assert(catfood.api_version==78);assert(compression.decompress(assert(compression.compress('after reload','zstd')),'zstd')=='after reload')`);
    console.log(passed+' compression interoperability, malformed input, limits, memory guard and cleanup scenarios passed');
}
module.exports={checkCompression};
