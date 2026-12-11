const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkIcons(runtime,command,{menu=false,missingGame=false,stallTasks=false}={}){
    let passed=0,serial=0;
    const good=async(source,expected='finished')=>{
        const marker='ICONS_PASS_'+(++serial),run=await runtime.start({documentId:'icon-'+serial,name:'Icon fixture',source:source+`\nprint('${marker}')`});
        const state={...run,output:run.output||''},deadline=Date.now()+20000;
        while(state.running&&Date.now()<deadline){for(const e of await runtime.poll())if(e.id===run.id){state.output+=e.output||'';Object.assign(state,{running:e.running,state:e.state,profile:e.profile});}if(state.running)await delay(10);}
        assert(!state.running&&state.state===expected&&(expected!=='finished'||state.output.includes(marker)),state.output+'\nSource: '+source);
        assert.equal(state.profile?.memoryBytes,0);passed++;return state;
    };
    const plain=await runtime.execute('assert(not pcall(mc.item_icon,0))');assert(plain.ok,plain.output);
    if(missingGame){await good(`local ok,err=pcall(mc.item_icon,0);assert(not ok and type(err)=='string');assert(2+2==4)`);console.log('Item icons fail safely without Minecraft');return;}
    if(stallTasks){const failed=await good(`local ok,err=pcall(mc.item_icon,0);assert(not ok and type(err)=='string');print('CLIENT_WAIT_CAUGHT')`,'failed');assert(failed.output.includes('CLIENT_WAIT_CAUGHT')&&failed.output.includes('script execution limit reached'),failed.output);await good(`assert(2+2==4)`);console.log('Stalled icon tasks fail within the execution budget and the next run recovers');return;}
    if(menu){await good(`local image,why=mc.item_icon(0);assert(image==nil and why=='no_player')`);console.log('Item icons report no_player at menus');return;}
    assert.equal(await command('init'),'ready');
    await good(`assert(catfood.api_version==78 and catfood.has('mc.item_icon'));local image=assert(mc.item_icon(0));assert(type(image)=='userdata' and image.width==32 and image.height==32);assert(mc.draw({{type='image',x=20,y=20,x2=84,y2=84,image=image}})==1);image:close();image:close();assert(image.width==nil);assert(not pcall(mc.draw,{{type='image',x=0,y=0,x2=32,y2=32,image=image}}));mc.clear_draw()`);
    assert.equal(await command('verify'),'clean');
    assert.equal(await command('pixels:32:0:0:true:true'),'32x32 00000000 ff00ff00 ff0000ff ffff00ff ffffffff ff0000ff');
    assert.equal(await command('pixels:32:0:0:false:false'),'32x32 00000000 ff00ff00 ff0000ff ff0000ff ff00ff00 ff0000ff');
    assert.equal(await command('pixels:32:35:0:true:false'),'32x32 00000000 ff00ff00 ff0000ff ff0000ff ff00ff00 ffffff00');
    await command('mode:modded');await good(`local image=assert(mc.item_icon(0,{size=64,glint=false,overlays=false}));assert(image.width==64);image:close()`);
    assert.equal(await command('pixels:32:0:0:false:false'),'32x32 00000000 ffff0000 ff0000ff ff0000ff ffff0000 ff0000ff');
    await command('mode:');
    await good(`for _,n in ipairs({16,64,128})do local i=assert(mc.item_icon(0,{size=n}));assert(i.width==n and i.height==n);i:close() end;for _,args in ipairs({{0,'armor'},{3,'armor'},{0,'container'},{9,'container'}})do local i=assert(mc.item_icon(args[1],{source=args[2]}));assert(i.width==32);i:close() end`);
    assert.equal(await command('verify'),'clean');
    await good(`local i,why=mc.item_icon(1);assert(i==nil and why=='empty');i,why=mc.item_icon(1,{source='armor'});assert(i==nil and why=='empty');i,why=mc.item_icon(5,{source='container'});assert(i==nil and why=='empty');assert(not pcall(mc.item_icon,2,{source='container'}))`);
    await command('mode:');
    for(const args of ['',`'0'`,`false`,`-1`,`36`,`0/0`,`math.huge`,`0,{size=15}`,`0,{size=129}`,`0,{size=32.5}`,`0,{size='32'}`,`0,{size=0/0}`,`0,{source='other'}`,`4,{source='armor'}`,`32768,{source='container'}`,`0,{overlays=1}`,`0,{glint='true'}`,`0,false`,`0,{unknown=true}`,`0,{[1]=true}`,`0,{['source'..string.char(0)]='armor'}`])await good(`local ok,err=pcall(function()return mc.item_icon(${args})end);assert(not ok and type(err)=='string')`);
    assert.equal(await command('counts'),'0 0 0 0');
    for(const mode of ['copy-failure','bad-copy','render-failure','framebuffer-change','read-framebuffer-change','world-change','player-change','slot-change','negative-count','bad-main','no-inventory','shader']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.item_icon,0);assert(not ok and type(err)=='string')`);assert.equal(await command('verify'),'clean');
        await command('mode:');await good(`assert(mc.item_icon(0)):close()`);assert.equal(await command('verify'),'clean');
    }
    for(const mode of ['container-change','window-change','bad-container','no-container']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.item_icon,0,{source='container'});assert(not ok and type(err)=='string')`);assert.equal(await command('verify'),'clean');
        await command('mode:');await good(`assert(mc.item_icon(0,{source='container'})):close()`);
    }
    await command('mode:zero-count');await good(`local i,s=mc.item_icon(0);assert(i==nil and s=='empty')`);
    await command('mode:mutate-copy');await good(`assert(mc.item_icon(0)):close();assert(mc.inventory_slot(0).count==32)`);assert.equal(await command('verify'),'clean');
    await command('mode:shader-change');await good(`assert(mc.item_icon(0,{glint=false,overlays=false})):close()`);assert.equal(await command('verify'),'clean');
    await command('mode:');
    await good(`for n=1,32 do assert(mc.item_icon(1)==nil) end;local image,why=mc.item_icon(0);assert(image==nil and why:find('rate limit',1,true));task.wait(1.05);assert(mc.item_icon(0)):close()`);
    await good(`local icons={};for n=1,64 do if n==33 then task.wait(1.05) end;icons[n]=assert(mc.item_icon(0)) end;local image,why=mc.item_icon(0);assert(image==nil and why:find('icon limit',1,true));assert(mc.draw({{type='image',x=0,y=0,x2=32,y2=32,image=icons[1]}})==1);for _,i in ipairs(icons)do i:close()end;task.wait(1.05);local kept={};for n=1,63 do if n==32 then task.wait(1.05) end;kept[n]=assert(mc.item_icon(0))end;local missing,err=mc.item_icon(0);assert(missing==nil and err:find('icon limit',1,true));mc.clear_draw();task.wait(1.05);kept[64]=assert(mc.item_icon(0));for _,i in ipairs(kept)do i:close()end`);
    assert.equal(await command('verify'),'clean');
    await good(`local icons={};for n=1,8 do icons[n]=assert(mc.item_icon(0))end;icons=nil;collectgarbage('collect');for n=1,8 do assert(mc.item_icon(0)):close()end`);
    await good(`local i=assert(mc.item_icon(0));mc.draw({{type='image',x=0,y=0,x2=32,y2=32,image=i}});error('Expected icon failure cleanup')`,'failed');
    const demo=await runtime.start({documentId:'icon-example',name:'Icon HUD example',source:fs.readFileSync(path.resolve(__dirname,'../../../examples/item-icons.lua'),'utf8')});
    assert(demo.running,demo.output);let ready=(demo.output||'').includes('Item icon HUD ready'),stopped=false;const deadline=Date.now()+6000;
    while(!ready&&Date.now()<deadline){for(const e of await runtime.poll())if(e.id===demo.id){assert(e.running,e.output);ready||=(e.output||'').includes('Item icon HUD ready');}if(!ready)await delay(10);}assert(ready,'Icon example did not become ready');await delay(200);await runtime.stop('icon-example');
    for(let n=0;n<100&&!stopped;n++){for(const e of await runtime.poll())if(e.id===demo.id&&e.state==='stopped'){stopped=true;assert.equal(e.profile.memoryBytes,0);}if(!stopped)await delay(10);}assert(stopped,'Icon HUD did not stop');passed++;
    assert.equal(await command('verify'),'clean');
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));
    await good(`local i=assert(mc.item_icon(0));assert(i.width==32);i:close()`);assert.equal(await command('verify'),'clean');
    console.log(passed+' managed icon/source/ownership/limit/recovery checks and real-OpenGL pixel/state checks passed');
}
module.exports={checkIcons};
