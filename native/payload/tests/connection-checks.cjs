const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
async function checkConnection(runtime,command,{menu=false}={}){
    let passed=0;
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output);passed++;};
    if(menu){await good('assert(mc.tab_list()==nil and mc.server()==nil)');console.log('Connection snapshots return nil at menus');return;}
    await good(`assert(catfood.api_version==78 and catfood.has('mc.tab_list') and catfood.has('mc.server'));local t=assert(mc.tab_list());assert(#t==2);assert(t[1].uuid=='00000000-0000-0000-0000-000000000001');assert(t[1].name=='Cat '..utf8.char(128008) and t[1].ping==-1 and t[1].display_name==nil);assert(t[1].game_mode=='survival' and t[1].game_mode_id==0);assert(t[2].name=='Zoe' and t[2].ping==245 and t[2].game_mode=='spectator' and t[2].game_mode_id==3);assert(t[2].display_name==utf8.char(167)..'a[VIP] Zoe'..utf8.char(167)..'r');local s=assert(mc.server());assert(s.singleplayer==false and s.address=='localhost:25565' and s.name=='Fixture server' and s.brand=='vanilla')`);
    await good(`local t=mc.tab_list();t[1].name='changed';local s=mc.server();s.brand='changed';assert(mc.tab_list()[1].name~='changed' and mc.server().brand=='vanilla')`);
    await command('mode:updated');await good(`assert(mc.tab_list()[2].ping==42 and mc.tab_list()[2].game_mode=='creative');assert(mc.server().name=='Changed' and mc.server().brand=='modded')`);
    for(const mode of ['menu','no-world','no-handler']){await command('mode:'+mode);await good(`assert(mc.tab_list()==nil and mc.server()==nil)`);}
    await command('mode:singleplayer');await good(`local s=mc.server();assert(s.singleplayer and s.address==nil and s.name==nil and s.brand=='vanilla');assert(#mc.tab_list()==2)`);
    await command('mode:no-server');await good(`local s=mc.server();assert(not s.singleplayer and s.name==nil and s.address==nil and s.brand=='vanilla')`);
    await command('mode:no-brand');await good(`assert(mc.server().brand==nil)`);
    await command('mode:null-mode');await good(`local t=mc.tab_list()[2];assert(t.game_mode==nil and t.game_mode_id==nil)`);
    await command('mode:not-set');await good(`local t=mc.tab_list()[2];assert(t.game_mode=='' and t.game_mode_id==-1)`);
    await command('mode:empty-name');await good(`assert(mc.tab_list()[2].name=='')`);
    await command('mode:large-display');await good(`assert(#mc.tab_list()[2].display_name==4096)`);
    await command('mode:maximum');await good(`local t=mc.tab_list();assert(#t==4096 and t[1].uuid=='00000000-0000-0000-0000-000000000000')`);
    await command('mode:empty');await good(`assert(json.encode(mc.tab_list())=='[]')`);
    for(const mode of ['null-list','null-entry','null-profile','null-uuid','duplicate','null-name','bad-unicode','nul-name','long-name','long-display','dense','budget','world-change','player-change','handler-change']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.tab_list);assert(not ok and type(err)=='string',${JSON.stringify(mode)})`);
        await command('mode:');await good(`assert(#mc.tab_list()==2 and mc.server().address=='localhost:25565')`);
    }
    for(const mode of ['long-address','bad-brand','world-change','player-change','handler-change','server-change','local-change']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.server);assert(not ok and type(err)=='string',${JSON.stringify(mode)})`);
        await command('mode:');await good(`assert(mc.server().brand=='vanilla')`);
    }
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/connection-info.lua'),'utf8'));
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));
    await good(`assert(catfood.api_version==78 and #mc.tab_list()==2 and mc.server().brand=='vanilla')`);
    console.log(passed+' tab-list/server snapshots, bounds, context and recovery checks passed');
}
module.exports={checkConnection};
