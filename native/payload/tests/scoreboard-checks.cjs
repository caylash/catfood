const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
async function checkScoreboard(runtime,command,{menu=false}={}){
    let passed=0;
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output);passed++;};
    if(menu){await good('assert(mc.scoreboard()==nil)');console.log('Scoreboard menu reads return nil');return;}
    await good(`local b=assert(mc.scoreboard());assert(catfood.has('mc.scoreboard'));assert(#b.objectives==2 and #b.teams==1 and #b.displays==2);assert(b.objectives[1].name=='rank' and b.objectives[2].name=='sidebar');assert(b.sidebar.slot==15 and b.sidebar.objective=='rank' and b.sidebar.title==string.char(194,167)..'eRanked');assert(#b.sidebar.lines==2 and b.sidebar.lines[1].name=='Alpha' and b.sidebar.lines[1].value==12 and b.sidebar.lines[2].name=='Beta');assert(b.sidebar.lines[1].text==string.char(194,167)..'c[R] Alpha!');assert(b.objectives[1].scores[1].name=='#hidden');local t=b.teams[1];assert(t.name=='red' and t.display_name=='Red team' and t.color=='red' and t.color_index==12 and t.friendly_fire and not t.see_invisible);assert(t.members[1]=='Alpha' and t.members[2]=='Beta');assert(b.displays[1].slot==1 and b.displays[2].slot==15)`);
    await good(`local b=mc.scoreboard();b.sidebar.title='changed';b.objectives[1].scores[1].name='changed';b.teams[1].members[1]='changed';local fresh=mc.scoreboard();assert(fresh.sidebar.title~='changed' and fresh.objectives[1].scores[1].name=='#hidden' and fresh.teams[1].members[1]=='Alpha')`);
    await command('title:Updated');await good(`assert(mc.scoreboard().sidebar.title=='Updated')`);
    await command('mode:fallback');await good(`local b=mc.scoreboard();assert(b.sidebar.slot==1 and b.sidebar.objective=='sidebar' and b.sidebar.title=='Fallback')`);
    await command('mode:empty-names');await good(`local b=mc.scoreboard();assert(b.sidebar.objective=='' and b.objectives[1].name=='' and b.teams[1].name=='');assert(b.sidebar.lines[3].name=='' and b.sidebar.lines[3].value==0 and b.sidebar.lines[3].team=='');assert(b.teams[1].members[1]=='')`);
    await command('mode:modded');await good(`local b=mc.scoreboard();assert(b.teams[1].name=='mod_team' and b.teams[1].display_name=='Mod team' and b.sidebar.lines[1].text=='mod:Alpha')`);
    await command('mode:clip');await good(`local b=mc.scoreboard();assert(#b.sidebar.lines==14);assert(b.sidebar.lines[1].value==19 and b.sidebar.lines[14].value==7);for _,line in ipairs(b.sidebar.lines)do assert(line.name:sub(1,1)~='#')end`);
    await command('mode:empty');await good(`local b=assert(mc.scoreboard());assert(b.sidebar==nil and json.encode(b.objectives)=='[]' and json.encode(b.teams)=='[]' and json.encode(b.displays)=='[]')`);
    await command('mode:null');await good(`assert(mc.scoreboard()==nil)`);
    for(const mode of ['broken','bad-name','bad-unicode','duplicate-objectives','dense-objectives','duplicate-teams','duplicate-scores','dense-scores','duplicate-members','dense-members','missing-objective','missing-team','bad-color','text-budget','world-change','player-change','board-change']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.scoreboard);assert(not ok and type(err)=='string',${JSON.stringify(mode)})`);
        await command('mode:');await good(`assert(mc.scoreboard().sidebar.objective=='rank')`);
    }
    const source=fs.readFileSync(path.resolve(__dirname,'../../../examples/scoreboard.lua'),'utf8');await good(source);
    console.log(passed+' scoreboard/team snapshots, formatting, bounds and recovery checks passed');
}
module.exports={checkScoreboard};
