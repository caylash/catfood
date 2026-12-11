const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkPlayerEvents(runtime,command,{menu=false}={}){
    let passed=0,serial=0;const runs=new Map();
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output);passed++;};
    const poll=async()=>{for(const event of await runtime.poll()){const run=runs.get(event.id);if(run){run.output+=event.output||'';Object.assign(run,{running:event.running,state:event.state,profile:event.profile});}}};
    const wait=async(run,predicate)=>{const deadline=Date.now()+5000;while(!predicate(run)&&Date.now()<deadline){await poll(run);if(!predicate(run))await delay(10);}assert(predicate(run),run.output||JSON.stringify(run));return run;};
    const start=async source=>{const documentId='events-'+(++serial);const run=await runtime.start({documentId,name:'Player event fixture',source:source+"\ntask.wait(.18);print('READY')"});const state={...run,documentId,output:run.output||''};runs.set(state.id,state);await wait(state,r=>r.output.includes('READY')||!r.running);assert(state.running,state.output);return state;};
    const finish=async(run,expected='finished')=>{await wait(run,r=>!r.running);assert.equal(run.state,expected,run.output);assert.equal(run.profile.memoryBytes,0);passed++;return run;};
    const stop=async run=>{await runtime.stop(run.documentId);await finish(run,'stopped');};
    const stable=async()=>{const before=await command('audit');await delay(220);assert.equal(await command('audit'),before,'sampler survived final unsubscribe/Stop');};
    const received=async(run,text)=>wait(run,r=>r.output.includes(text)||!r.running);
    const lines=run=>run.output.split('\n').filter(line=>line.startsWith('EVENT ')).map(line=>{const split=line.indexOf(' ',6);return {name:line.slice(6,split),payload:JSON.parse(line.slice(split+1))};});
    const watch=names=>`for _,name in ipairs(${JSON.stringify(names).replaceAll('[','{').replaceAll(']','}')})do events.on(name,function(payload)print('EVENT '..name..' '..json.encode(payload))end)end`;
    await good(`assert(require('events')==events and catfood.has('events.on') and catfood.has('events.once') and catfood.has('events.off') and not catfood.has('events.unknown'));assert(__catfood_status==nil);local ok,err=pcall(events.on,'healthChange',function()end);assert(not ok and err:find('managed'));for _,name in ipairs({'unknown','worldJoin','hitDealt','damageTaken','',false,42,{}})do assert(not pcall(events.on,name,function()end))end;assert(not pcall(events.on,'death',false));assert(not pcall(events.off,{}));assert(not pcall(events.off,nil))`);
    if(menu){
        const run=await start(watch(['healthChange','death','respawn']));assert.equal(lines(run).length,0);await command('join');await delay(220);await poll(run);assert.equal(lines(run).length,0);await command('set:health:12');await received(run,'EVENT healthChange');assert.equal(lines(run)[0].payload.previous,20);await stop(run);await stable();console.log(passed+' menu-to-world event baseline and cleanup checks passed');return;
    }
    await command('reset');
    const scalars=await start(watch(['healthChange','hungerChange','armorChange','experienceChange','levelChange','hotbarSelectionChange']));assert.equal(lines(scalars).length,0);assert.equal(scalars.profile.listeners,1);await command('scalars');await received(scalars,'EVENT hotbarSelectionChange');
    assert.deepEqual(lines(scalars),[
        {name:'healthChange',payload:{previous:18.5,current:12}},{name:'hungerChange',payload:{previous:17,current:10}},{name:'armorChange',payload:{previous:15,current:4}},
        {name:'experienceChange',payload:{previous:.375,current:.5}},{name:'levelChange',payload:{previous:12,current:20}},{name:'hotbarSelectionChange',payload:{previous:1,current:9}}
    ]);await delay(160);await poll(scalars);assert.equal(lines(scalars).length,6);assert.equal((await command('audit')).split(' ')[1],'0');await stop(scalars);await stable();passed++;
    await command('reset');await command('mode:effects-broken');
    const selective=await start(watch(['healthChange']));await command('set:health:12');await received(selective,'EVENT healthChange');assert(selective.running);assert.equal((await command('audit')).split(' ')[1],'0');await stop(selective);passed++;
    await command('reset');
    const copies=await start(`local first,second;first=events.on('healthChange',function(p)assert(p.current==12 and p.previous==18.5);p.current=-100;events.off(first)end);second=events.once('healthChange',function(p)assert(p.current==12 and p.previous==18.5);assert(events.off(second)==false and second:disconnect()==false);print('COPIES')end)`);await command('set:health:12');await finish(copies);assert(copies.output.includes('COPIES'));await stable();
    await command('reset');
    const quota=await start(`local subscriptions={};for i=1,32 do subscriptions[i]=events.on('healthChange',function()assert(i==1);for _,s in ipairs(subscriptions)do assert(events.off(s))end;print('QUOTA')end)end;assert(not pcall(events.on,'death',function()end));assert(not pcall(events.once,'death',function()end))`);assert.equal(quota.profile.listeners,1);await command('set:health:12');await finish(quota);assert(quota.output.includes('QUOTA'));await stable();
    await command('reset');
    const rollback=await start(`local timers={};for i=1,32 do timers[i]=catfood.every(60,function()end)end;assert(not pcall(events.on,'death',function()end));for _,timer in ipairs(timers)do timer:disconnect()end;events.once('healthChange',function()print('ROLLBACK')end)`);await command('set:health:12');await finish(rollback);assert(rollback.output.includes('ROLLBACK'));await stable();
    await command('reset');
    const mutations=await start(`local a,b,new;a=events.on('healthChange',function()assert(events.off(b) and events.off(a));print('OLD');new=events.once('healthChange',function(p)assert(p.previous==12 and p.current==8);print('NEW')end)end);b=events.on('healthChange',function()error('removed listener fired')end)`);await command('set:health:12');await received(mutations,'OLD');await delay(240);await command('set:health:8');await finish(mutations);assert(mutations.output.includes('NEW'));await stable();
    await command('reset');
    const effects=await start(watch(['effectAdded','effectChanged','effectRemoved']));assert.equal(effects.profile.listeners,1);
    await command('effect:1:1:321');await received(effects,'EVENT effectAdded');let message=lines(effects).at(-1);assert.equal(message.payload.effect,'minecraft:speed');assert.equal(message.payload.current.level,2);assert.equal(message.payload.current.amplifier,1);assert.equal(message.payload.previous,undefined);
    await command('effect:1:1:319');await delay(220);await poll(effects);assert.equal(lines(effects).length,1,'ordinary effect countdown emitted a change');
    await command('effect:1:1:400');await wait(effects,r=>lines(r).length===2);assert.equal(lines(effects)[1].payload.previous.duration,319);assert.equal(lines(effects)[1].payload.current.duration,400);
    await command('effect:1:2:398:1:0');await wait(effects,r=>lines(r).length===3);assert.equal(lines(effects)[2].payload.current.level,3);assert.equal(lines(effects)[2].payload.current.particles,false);
    await command('effect:100:0:200');await wait(effects,r=>lines(r).length===4);assert.equal(lines(effects)[3].payload.effect,'example:haste');
    await command('effect:99:0:100');await wait(effects,r=>lines(r).length===5);assert.equal(lines(effects)[4].payload.effect,undefined);assert.equal(lines(effects)[4].payload.id,99);
    await command('effect:1');await wait(effects,r=>lines(r).length===6);assert.equal(lines(effects)[5].name,'effectRemoved');assert.equal(lines(effects)[5].payload.previous.level,3);assert.equal(lines(effects)[5].payload.current,undefined);await stop(effects);passed++;
    await command('reset');
    const nested=await start(`local a,b;a=events.on('effectAdded',function(p)p.current.level=-1;p.current.registry_name='changed';events.off(a)end);b=events.once('effectAdded',function(p)assert(p.current.level==2 and p.current.registry_name=='minecraft:speed');print('NESTED')end)`);await command('effect:1:1:100');await finish(nested);assert(nested.output.includes('NESTED'));
    await command('reset');
    const lifecycle=await start(watch(['healthChange','death','respawn']));await command('death');await received(lifecycle,'EVENT death');assert.equal(lines(lifecycle).filter(e=>e.name==='death').length,1);await command('death');await delay(160);await poll(lifecycle);assert.equal(lines(lifecycle).filter(e=>e.name==='death').length,1);
    await command('absent');await delay(160);await command('respawn');await received(lifecycle,'EVENT respawn');assert.equal(lines(lifecycle).filter(e=>e.name==='healthChange').length,1,'respawn compared two player objects');
    await command('replace');await delay(160);await poll(lifecycle);assert.equal(lines(lifecycle).filter(e=>e.name==='respawn').length,1);
    await command('death');await wait(lifecycle,r=>lines(r).filter(e=>e.name==='death').length===2);await command('leave');await delay(160);await command('join');await delay(220);await poll(lifecycle);assert.equal(lines(lifecycle).filter(e=>e.name==='respawn').length,1,'reconnect was mistaken for respawn');await stop(lifecycle);passed++;
    await command('reset');await command('death');
    const initialDead=await start(watch(['death','respawn']));assert.equal(lines(initialDead).length,0);await command('revive');await received(initialDead,'EVENT respawn');assert.equal(lines(initialDead)[0].name,'respawn');await stop(initialDead);passed++;
    await command('reset');
    const context=await start(watch(['healthChange','respawn','effectAdded','effectRemoved']));await command('replace-changed');await delay(220);await poll(context);assert.equal(lines(context).length,0);await command('set:health:3');await received(context,'EVENT healthChange');assert.equal(lines(context)[0].payload.previous,5);await command('join-changed');await delay(220);await poll(context);assert.equal(lines(context).length,1);await stop(context);passed++;
    await command('reset');await command('shadow');
    const shadow=await start(watch(['experienceChange','levelChange']));await command('set:xp:0.5');await received(shadow,'EVENT experienceChange');assert.equal(lines(shadow)[0].payload.previous,.375);await stop(shadow);passed++;
    for(const mode of ['non-finite','bad-xp','bad-hotbar','no-inventory','player-change','world-change','attached-change','inventory-change','armor-broken','effects-broken','bad-effect-name','long-effect-name','duplicate-effect','dense-effects','negative-effect','null-registry','bad-effect-id']){
        await command('reset');if(['null-registry','bad-effect-id'].includes(mode))await command('effect:1:0:100');
        const failed=await start(`events.on('healthChange',function()error('partial status escaped')end);events.on('effectAdded',function()error('partial effect escaped')end)`);await command('mode:'+mode);await finish(failed,'failed');assert(!failed.output.includes('partial status escaped')&&!failed.output.includes('partial effect escaped'),failed.output);await stable();
    }
    await command('reset');
    const failure=await start(`events.on('healthChange',function()error('Expected event callback failure')end)`);await command('set:health:12');await finish(failure,'failed');assert(failure.output.includes('Expected event callback failure'));await stable();
    await command('reset');
    const first=await start(watch(['healthChange'])),second=await start(watch(['healthChange']));await command('set:health:12');await received(first,'EVENT healthChange');await received(second,'EVENT healthChange');await stop(first);await command('set:health:8');await wait(second,r=>lines(r).length===2);assert.equal(lines(second)[1].payload.previous,12);await stop(second);await stable();passed++;
    await command('reset');const example=await start(fs.readFileSync(path.resolve(__dirname,'../../../examples/player-events.lua'),'utf8'));await command('set:health:12');await received(example,'healthChange');await stop(example);await stable();
    const retiring=await start(watch(['healthChange']));const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));await stable();passed++;
    const fresh=await start(`events.once('healthChange',function(p)assert(p.current==7);print('RELOADED')end)`);await command('set:health:7');await finish(fresh);assert(fresh.output.includes('RELOADED'));await stable();
    console.log(passed+' player event baseline, payload, effects, identity, quota and cleanup scenarios passed');
}
module.exports={checkPlayerEvents};
