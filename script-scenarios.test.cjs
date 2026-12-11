const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=__dirname;
execFileSync(path.join(root,'native/payload/build/luajit/src/luajit.exe'),['script-scenarios.test.lua'],{cwd:root,stdio:'inherit',windowsHide:true,timeout:10000});
execFileSync(path.join(root,'native/payload/build/luajit/src/luajit.exe'),['persistent-hud.test.lua'],{cwd:root,stdio:'inherit',windowsHide:true,timeout:10000});
const cases=[
    ...['oneclient','named','lunar'].flatMap(profile=>[['--profile='+profile,'--nbt-mode=empty'],['--profile='+profile,'--nbt-mode=empty','--item-mode=modded']]),
    ...['--menu','--no-world','--no-key-focus','--key-screen'].map(arg=>[arg]),
    ['--more-mode=broken'],['--action-mode=broken'],['--nbt-mode=broken'],
    ['--nbt-mode=full'],['--script-hold'],['--script-butterfly']
];
for(const args of cases){
    execFileSync(process.execPath,['native/payload/tests/pipe-test.cjs','--script-scenarios',...args],{cwd:root,stdio:'inherit',windowsHide:true,timeout:30000});
}
console.log(cases.length+' native script scenarios passed');
