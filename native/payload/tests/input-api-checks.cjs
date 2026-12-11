const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkInputApi(runtime,command,{menu=false}={}){
    let serial=0,passed=0;
    const start=async(source,allowFailure=false)=>{const documentId='input-'+(++serial),run=await runtime.start({documentId,source});assert(run.ok||allowFailure,JSON.stringify(run));return {...run,documentId};};
    const finish=async(run,state='finished')=>{let output=run.output||'',running=run.running;if(!running)assert.equal(run.state,state,output);const deadline=Date.now()+8000;while(running&&Date.now()<deadline){for(const event of await runtime.poll())if(event.id===run.id){output+=event.output;running=event.running;if(!running)assert.equal(event.state,state,output);}if(running)await delay(10);}assert(!running,output);return output;};
    const good=async source=>{const output=await finish(await start(source));assert(output.includes('passed'),output);passed++;};
    const stop=async run=>{await runtime.stop(run.documentId);await finish(run,'stopped');};
    const stats=async()=> (await command('stats')).split(' ').map(Number);
    const clean=async()=>{for(let i=0;i<100;i++){const state=await stats();if(state[0]===0&&state[1]===0&&state[2]===0&&state[5]===0)return;await delay(10);}assert.fail('Input binding or watchdog survived cleanup');};
    await command('stats');
    const cursor=await runtime.execute(`assert(__catfood_input==nil and require('input')==input and catfood.has('input.key'));local p,err=input.cursor();assert(p,err);assert(p.x==320 and p.y==539 and p.gui_x==160 and p.gui_y==269 and p.width==1280 and p.height==720 and p.gui_width==640 and p.gui_height==360);p.x=0;assert(input.cursor().x==320);local ok,why=input.key('W',true);assert(ok==nil and why:find('managed',1,true));print('cursor passed')`);assert(cursor.ok,cursor.output);passed++;
    await good(`assert(not pcall(input.key,'W',1));assert(not pcall(input.mouse,0,'yes'));for _,key in ipairs({'bad','NO_SUCH_KEY',''})do local ok,err=input.key(key,true);assert(ok==nil and err)end;for _,button in ipairs({-1,16,.5,0/0})do local ok,err=input.mouse(button,true);assert(ok==nil and err)end;assert(input.release()==0);print('input validation passed')`);await clean();
    if(menu){await good(`assert(input.key('W',true)==false and input.mouse(0,true)==false);assert(input.release()==0);print('menu suppression passed')`);await clean();console.log(passed+' mapped input scenarios passed at menus');return;}
    const initial=await stats();
    const held=await start(`assert(input.key('W',true));assert(input.key('W',true));assert(input.mouse(0,true));assert(not mc.key_down('W'));task.wait(.3);assert(input.key('W',false));assert(not input.key('W',false));assert(input.mouse(0,false));assert(input.release()==0);print('binding holds passed')`);
    let state=await stats();assert.equal(state[0],1);assert.equal(state[2],1);assert.equal(state[3],initial[3]+1);assert.equal(state[4],initial[4]+1);assert((await finish(held)).includes('passed'));await clean();passed++;
    await good(`local ok,err=input.key('F6',true);assert(ok==nil and err:find('no active',1,true));assert(input.key('A',true));assert(input.key('W',true));assert(input.mouse(0,true));assert(input.release()==3);assert(input.release()==0);print('bound key lookup and release passed')`);await clean();
    await good(`for i=70,85 do assert(input.key('KEY'..i,true))end;local ok,err=input.key('KEY86',true);assert(ok==nil and err:find('16',1,true));assert(input.release()==16);print('mod binding and hold quota passed')`);await clean();
    await command('physical-on');await good(`assert(input.key('W',true));assert(input.key('W',false));print('physical key restoration passed')`);assert.equal((await stats())[0],1);await command('physical-off');await clean();
    const first=await start(`assert(input.key('W',true));catfood.every(1,function()end)`);await stats();const second=await start(`assert(input.key('W',true));catfood.every(1,function()end)`);assert.equal((await stats())[0],1);await stop(first);assert.equal((await stats())[0],1);await stop(second);await clean();passed++;
    for(const [change,restore] of [['inactive','active'],['screen-open','screen-close'],['world-change',null],['player-change',null]]){
        const run=await start(`assert(input.key('W',true));assert(input.mouse(0,true));task.wait(.3);assert(input.release()==0);print('context release passed')`);assert.equal((await stats())[0],1);await command(change);await delay(150);assert.equal((await stats())[0],0);assert.equal((await stats())[2],0);assert((await finish(run)).includes('passed'));if(restore)await command(restore);await clean();passed++;
    }
    for(const [change,restore] of [['rebind','reset-bind'],['replace-bind',null]]){
        const run=await start(`assert(input.key('W',true));task.wait(.3);assert(input.release()==0);print('binding replacement cleanup passed')`);assert.equal((await stats())[0],1);await command(change);await delay(150);assert.equal(await command('old-held'),'0');assert((await finish(run)).includes('passed'));if(restore)await command(restore);await clean();passed++;
    }
    await good(`local timers={};for i=1,32 do timers[i]=catfood.every(60,function()end)end;local ok,err=input.key('W',true);assert(ok==nil and err);for _,t in ipairs(timers)do t:disconnect()end;print('timer rollback passed')`);await clean();
    const ended=await start(`assert(input.key('W',true));catfood.every(1,function()end)`);assert.equal((await stats())[0],1);await stop(ended);await clean();passed++;
    const failure=await start(`assert(input.key('W',true));error('Expected input failure')`,true);assert((await finish(failure,'failed')).includes('Expected input failure'));await clean();passed++;
    const retiring=await start(`assert(input.key('W',true));catfood.every(1,function()end)`);assert.equal((await stats())[0],1);assert((await runtime.reload()).ok);await clean();passed++;
    await good(`assert(catfood.api_version==78);assert(input.key('W',true));assert(input.release()==1);print('replacement input runtime passed')`);await clean();
    await command('lease');assert.equal((await stats())[0],1);await delay(2300);await clean();passed++;
    await command('stall-tick');try{
        const began=Date.now(),stalled=await start(`local ok,err=input.key('W',true);assert(ok==nil and err:find('TimeoutException',1,true));print('stalled binding recovered');error('Expected stalled input failure')`,true);
        assert((await finish(stalled,'failed')).includes('stalled binding recovered'));assert(Date.now()-began<4000);
    }finally{await command('release-tick');}await clean();passed++;
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/input-holds.lua'),'utf8'));await clean();
    console.log(passed+' mapped owned input scenarios passed');
}
module.exports={checkInputApi};
