const assert=require('node:assert/strict');
async function checkClientInfo(runtime,{menu,zeroState,brokenState,fullscreen,windowMode,noKeyFocus,keyScreen,paused,singleplayer,stallTasks,clientChecks}) {
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(stallTasks){await good('local ok,err=pcall(mc.client);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number" and type(mc.window().width)=="number")');return;}
    if(clientChecks){
        await good('assert(type(mc.client())=="table")');await new Promise(resolve=>setTimeout(resolve,100));
        await good('for i=1,20 do local c=mc.client();local revision=c.fps;local flag=revision%2==1;assert(revision>0 and c.window.width==revision and c.window.height==revision);assert(c.paused==flag and c.singleplayer==flag and c.game_focused==flag and c.screen_open==flag and c.window.fullscreen==flag and c.window.focused==false) end');
        console.log('Coherent client/render-size/status revisions on the client thread passed');return;
    }
    if(brokenState||windowMode){
        await good('for i=1,25 do assert(not pcall(mc.window) and not pcall(mc.client)); assert(type(mc.fps())=="number") end');return;
    }
    await good(`local w=mc.window(); assert(w.width==${zeroState?0:1280} and w.height==${zeroState?0:720} and w.fullscreen==${fullscreen} and w.focused==false); local c=mc.client(); assert(c.fps==${menu?0:144} and c.paused==${paused} and c.singleplayer==${singleplayer} and c.game_focused==${!noKeyFocus} and c.screen_open==${keyScreen}); assert(c.window.width==w.width and c.window.fullscreen==w.fullscreen); w.width=-1; assert(mc.window().width~=-1); assert(json.decode(json.encode(c)).window.focused==false)`);
    console.log('Window dimensions, zero values, fullscreen, client status, menus and copied records passed');
}
module.exports={checkClientInfo};
