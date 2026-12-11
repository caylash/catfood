const {execFileSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const cases=[];
for(const profile of ['oneclient','named','lunar']){
    for(const mode of ['', 'world-changed','player-changed','position-world-changed','position-player-changed','missing-position','bad-kind','missing-vector','non-finite-vector','missing-face','face-north'])cases.push(['--target-snapshot','--profile='+profile,'--target-read-mode='+mode]);
    for(const arg of ['--menu','--no-world','--world=miss','--world=entity','--world=unloaded'])cases.push(['--target-snapshot','--profile='+profile,arg]);
    for(const mode of ['','shadowed','player','entity','missing-vector','non-finite-vector','none','block','miss','dead','other-world'])cases.push(['--entity-target','--profile='+profile,'--target-mode='+mode]);
    for(const mode of ['alive-player','bounds-world','id-target','name-entity','registry-kind','registry-entityworld','registry-fails'])cases.push(['--entity-target','--target-mode=entity','--profile='+profile,'--entity-read-mode='+mode]);
}
for(const args of cases)execFileSync(process.execPath,['native/payload/tests/pipe-test.cjs',...args],{cwd:root,stdio:'inherit',windowsHide:true,timeout:30000});
console.log(cases.length+' target detail, canonical field, context guard and recovery fixtures passed');
