const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkFonts(runtime,command,{menu=false,missingGame=false,stallTasks=false}={}){
    let passed=0,serial=0;const states=new Map();
    const poll=async()=>{for(const e of await runtime.poll()){const s=states.get(e.id);if(s){s.output+=e.output||'';Object.assign(s,{running:e.running,state:e.state,profile:e.profile});}}};
    const wait=async(s,condition)=>{const deadline=Date.now()+10000;while(!condition(s)&&Date.now()<deadline){await poll();if(!condition(s))await delay(10);}assert(condition(s),s.output||JSON.stringify(s));return s;};
    const start=async source=>{const documentId='font-'+(++serial),run=await runtime.start({documentId,name:'Font fixture',source});const s={...run,documentId,output:run.output||''};states.set(s.id,s);return s;};
    const good=async source=>{const s=await start(source+"\nprint('FONT_PASS')");await wait(s,s=>!s.running);assert.equal(s.state,'finished',s.output+'\nSource: '+source);assert(s.output.includes('FONT_PASS'),s.output);assert.equal(s.profile.memoryBytes,0);passed++;return s;};
    const plain=async source=>{const s=await runtime.execute(source);assert(s.ok,s.output+'\nSource: '+source);passed++;};
    const opts="{font='minecraft'}";
    if(missingGame||stallTasks){await plain(`local ok,err=pcall(mc.measure_text,'Text',${opts});assert(not ok and type(err)=='string');assert(mc.measure_text('System')>0)`);console.log('Minecraft font queries fail safely '+(missingGame?'without Minecraft':'when client tasks stall'));return;}
    assert.equal(await command('init'),'ready');
    await plain(`assert(catfood.api_version==78);local w,h=mc.measure_text('ab',${opts});assert(w==14 and h==11);w,h=mc.measure_text('ab',{font='minecraft',size=18,shadow=true});assert(w==30 and h==24);assert(mc.measure_text('')==0);assert(mc.measure_text('System',{font='system',size=18})==mc.measure_text('System',18))`);
    assert.equal(await command('verify'),'clean');
    await good(`assert(mc.draw({{type='text',x=20,y=20,text='A',font='minecraft',color='#5555FF'}})==1);assert(mc.draw({{type='text',x=80,y=20,text='A',font='minecraft',color='#5555FF',align='right',opacity=.5}})==1);assert(mc.draw({{type='text',x=60,y=20,text='A',font='minecraft',color='#5555FF',align='center'}})==1)`);
    assert.equal((await command('stats')).split(' ')[0],'1','Position/opacity/alignment must reuse the cached raster');assert.equal(await command('verify'),'clean');
    const pixel=async(text,shadow=false,size=9)=>{const encoded=Buffer.from(text).toString('base64');return (await command(`pixels:${size}:${shadow}:5555ff:${encoded}`)).split(' ').map((s,i)=>i===2?s:Number(s));};
    const normal=await pixel('A'),shadow=await pixel('A',true),red=await pixel('\u00a7cA'),unicode=await pixel('\u732b'),bold=await pixel('\u00a7lA');
    assert.deepEqual(normal.slice(0,3),[8,11,'0']);assert(normal[3]>0&&normal[5]>0&&normal[4]===0&&normal[6]===0);assert(shadow[0]===9&&shadow[1]===12&&shadow[6]>0);assert(red[4]>0&&red[5]===0);assert(unicode[0]===10&&unicode[3]>0);assert(bold[0]===9&&bold[3]>normal[3]);assert.equal(await command('verify'),'clean');
    await plain(`local s=utf8.char(167);assert(mc.measure_text(s..'lab',${opts})==16);assert(mc.measure_text(s..'c'..s..'lab',${opts})==16);assert(mc.measure_text(utf8.char(29483)..utf8.char(128008),${opts})==18);assert(mc.measure_text(s..'a',${opts})==0);local w,h=mc.measure_text('',${opts});assert(w==0 and h==11)`);
    await plain(`local s=utf8.char(167);assert(mc.truncate_text('abcdef',20,${opts})=='a'..utf8.char(8230));assert(mc.truncate_text(s..'labcdef',20,${opts})==s..'la'..utf8.char(8230));assert(mc.truncate_text('abcdef',0,${opts})=='');local a=mc.wrap_text('abcd',14,${opts});assert(#a==2 and a[1]=='ab' and a[2]=='cd');a=mc.wrap_text(s..'a'..s..'labcd',16,${opts});assert(#a==2 and a[1]==s..'a'..s..'lab' and a[2]==s..'a'..s..'lcd');a=mc.wrap_text(utf8.char(29483)..utf8.char(128008),10,${opts});assert(#a==2 and a[1]==utf8.char(29483) and a[2]==utf8.char(128008));a=mc.wrap_text('ab',0,${opts});assert(#a==2 and a[1]=='a' and a[2]=='b');a=mc.wrap_text('a\\nb\\n',100,${opts});assert(#a==3 and a[3]=='')`);
    await command('mode:');
    for(const options of [`{font='other'}`,`{font=1}`,`{font='minecraft',size=7}`,`{font='minecraft',size=129}`,`{font='minecraft',size='9'}`,`{font='minecraft',size=0/0}`,`{font='minecraft',shadow=1}`,`{font='system',shadow=true}`,`{font='minecraft',unknown=true}`,`{font='minecraft',[1]=true}`])await plain(`assert(not pcall(mc.measure_text,'text',${options}))`);
    for(const expression of [`mc.measure_text(string.char(255),${opts})`,`mc.measure_text('a\\nb',${opts})`,`mc.measure_text(string.rep('x',257),${opts})`,`mc.wrap_text('a'..string.char(0),20,${opts})`,`mc.truncate_text('text',-1,${opts})`])await plain(`assert(not pcall(function()return ${expression} end))`);
    for(const commandText of [`{type='text',x=0,y=0,text='A',font='bad'}`,`{type='text',x=0,y=0,text='A',font='minecraft',shadow=1}`,`{type='text',x=0,y=0,text='A',shadow=true}`])await good(`assert(not pcall(mc.draw,{${commandText}}))`);
    await good(`local commands={};for n=1,17 do commands[n]={type='text',x=0,y=0,text='A',font='minecraft'}end;assert(not pcall(mc.draw,commands))`);
    assert.equal((await command('stats')).split(' ')[0],'0','Rejected frames must not render glyphs');
    await good(`local cmd={type='text',x=0,y=0,text='Text',font='minecraft'};for n=1,80 do assert(mc.draw({cmd})==1)end;mc.clear_draw();assert(mc.draw({cmd})==1)`);assert.equal((await command('stats')).split(' ')[0],'2');
    await command('mode:');
    await good(`for frame=1,3 do local c={};for n=1,16 do c[n]={type='text',x=n,y=frame,text='Label '..((frame-1)*16+n),font='minecraft'}end;assert(mc.draw(c)==16);collectgarbage('collect')end`);assert.equal((await command('stats')).split(' ')[0],'48');assert.equal(await command('verify'),'clean');
    await good(`for n=1,64 do mc.draw({{type='text',x=0,y=0,text='Unique '..n,font='minecraft'}})end;assert(not pcall(mc.draw,{{type='text',x=0,y=0,text='Rate limit',font='minecraft'}}));task.wait(1.05);assert(mc.draw({{type='text',x=0,y=0,text='Recovered',font='minecraft'}})==1)`);
    for(const mode of ['bad-width','bad-height','font-change','no-resources']){
        await command('mode:'+mode);await plain(`assert(not pcall(mc.measure_text,'A',${opts}))`);assert.equal(await command('verify'),'clean');await command('mode:');await plain(`assert(mc.measure_text('A',${opts})==8)`);
    }
    for(const mode of ['draw-failure','draw-font-change','reload-during-draw','read-framebuffer-change']){
        await command('mode:'+mode);await good(`assert(not pcall(mc.draw,{{type='text',x=0,y=0,text='Broken',font='minecraft'}}))`);assert.equal(await command('verify'),'clean');await command('mode:');await good(`assert(mc.draw({{type='text',x=0,y=0,text='Recovered',font='minecraft'}})==1)`);
    }
    await good(`assert(not pcall(mc.draw,{{type='text',x=0,y=0,text=string.rep('X',256),font='minecraft',size=128}}));assert(mc.draw({{type='text',x=0,y=0,text='',font='minecraft'}})==1)`);
    await command('mode:short-height');await plain(`local o={font='minecraft',size=128};assert(not pcall(mc.measure_text,string.rep('a',256),o));assert(mc.truncate_text(string.rep('a',256),512,o)=='');assert(#mc.wrap_text('abc',512,o)==3)`);
    await command('mode:');
    const reloadRun=await start(`local o=${opts};local w=mc.measure_text('Pack',o);local c={{type='text',x=0,y=0,text='Pack',font='minecraft'}};mc.draw(c);print('CACHE_READY');repeat task.wait(.02) until mc.measure_text('Pack',o)~=w;mc.draw(c);print('CACHE_RELOADED')`);
    await wait(reloadRun,s=>s.output.includes('CACHE_READY')||!s.running);assert(reloadRun.running,reloadRun.output);assert.equal((await command('stats')).split(' ')[0],'1');await command('reload');await wait(reloadRun,s=>!s.running);assert.equal(reloadRun.state,'finished',reloadRun.output);assert(reloadRun.output.includes('CACHE_RELOADED'));assert.equal((await command('stats')).split(' ')[0],'2');assert.equal((await command('stats')).split(' ')[2],'1');passed++;
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));await command('mode:');await good(`mc.draw({{type='text',x=0,y=0,text='After reload',font='minecraft'}})`);assert.equal((await command('stats')).split(' ')[2],'1');assert.equal(await command('verify'),'clean');
    const demo=await start(fs.readFileSync(path.resolve(__dirname,'../../../examples/minecraft-font.lua'),'utf8'));await wait(demo,s=>s.output.includes('Minecraft font HUD ready')||!s.running);assert(demo.running,demo.output);await delay(220);await poll();assert(demo.running,demo.output);await runtime.stop(demo.documentId);await wait(demo,s=>!s.running);assert.equal(demo.state,'stopped',demo.output);assert.equal(demo.profile.memoryBytes,0);assert.equal(await command('verify'),'clean');passed++;
    console.log(passed+' Minecraft font metrics/layout/cache/validation checks and real-OpenGL glyph/state checks passed'+(menu?' at menus':''));
}
module.exports={checkFonts};
