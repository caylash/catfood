const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'catfood-projection-'));
const build=path.join(root,'native/mapper/build');
const javaBin='C:/Program Files/Eclipse Adoptium/jdk-21.0.12.101-hotspot/bin';
try {
    execFileSync('cmake',['--build',build,'--config','Release','--target','catfood_mob_overlay_test'],{stdio:'inherit',windowsHide:true});
    execFileSync(path.join(build,'payload/Release/catfood_mob_overlay_test.exe'),[path.join(build,'payload/esp-preview.bmp')],{stdio:'inherit',windowsHide:true});
    execFileSync(path.join(javaBin,'javac.exe'),['--release','8','-Xlint:-options','-d',directory,path.join(root,'native/payload/java/catfood/runtime/v5/MobQuery.java'),...['Projection','CameraSnapshot','MobQuery'].map(name=>path.join(root,'native/payload/java/catfood/runtime/v22',name+'.java')),path.join(__dirname,'MobProjectionTest.java'),path.join(__dirname,'PointProjectionTest.java')],{stdio:'inherit',windowsHide:true});
    execFileSync(path.join(javaBin,'java.exe'),['-cp',directory,'MobProjectionTest'],{stdio:'inherit',windowsHide:true});
    execFileSync(path.join(javaBin,'java.exe'),['-cp',directory,'PointProjectionTest'],{stdio:'inherit',windowsHide:true});
} finally {
    const tempRoot=fs.realpathSync(os.tmpdir())+path.sep;
    if(fs.realpathSync(directory).startsWith(tempRoot))fs.rmSync(directory,{recursive:true,force:true});
}
