const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
async function checkWorkspace(runtime,directory){
    let count=0;
    async function good(source,documentId='workspace-main'){
        const r=await runtime.start({documentId,source});assert(r.ok,JSON.stringify(r));let output=r.output||'',running=r.running;const deadline=Date.now()+12000;
        try{while(running&&Date.now()<deadline){for(const event of await runtime.poll())if(event.id===r.id){output+=event.output;running=event.running;if(!running)assert.equal(event.state,'finished',output);}if(running)await new Promise(resolve=>setTimeout(resolve,10));}assert(!running,'Storage script did not finish: '+output);assert(output.includes('passed'),output);count++;}finally{await runtime.stop(documentId);}
    }
    await good(String.raw`
        assert(__catfood_storage==nil and __catfood_workspace_codec==nil)
        assert(require('fs')==fs and require('config')==config and catfood.has('fs.readfile') and catfood.has('config.save'))
        assert(fs.createfolder('tests'))
        assert(fs.writefile('tests/data','a'..string.char(0,255)))
        assert(fs.appendfile('tests/data','b'))
        assert(fs.readfile('tests/data')=='a'..string.char(0,255)..'b')
        assert(fs.isfile('tests/data') and fs.isfolder('tests'))
        assert(fs.isfile('missing')==false and fs.isfile('missing/child')==false)
        local info=assert(fs.stat('tests/data'));assert(info.type=='file' and info.size==4 and info.modified>0)
        assert(fs.copyfile('tests/data','tests/copy'));assert(not fs.copyfile('tests/data','tests/copy'))
        assert(fs.rename('tests/copy','tests/renamed'));assert(not fs.rename('tests/data','tests/renamed'))
        assert(not fs.delfolder('tests'));assert(#fs.listfiles('tests')==2)
        assert(fs.delfile('tests/renamed'));assert(fs.delfile('tests/data'));assert(fs.delfolder('tests'))
        assert(fs.writefile('unicode-猫','ok'));assert(fs.readfile('unicode-猫')=='ok');assert(fs.delfile('unicode-猫'))
        for _,bad in ipairs({'../escape','x/../escape','/absolute','C:/escape','x:stream','NUL','COM1.txt','x.','x ','x//y','x/',[[\\server\share]],'x'..string.char(0)}) do
            local ok,result=pcall(fs.writefile,bad,'bad');assert(not ok or not result,bad)
        end
        assert(not pcall(fs.writefile,'too-big',string.rep('a',1048577)))
        assert(fs.writefile('boundary',string.rep('b',1048576)))
        assert(not fs.appendfile('boundary','x'));assert(#fs.readfile('boundary')==1048576);assert(fs.delfile('boundary'))
        print('files passed')
    `);
    await good(String.raw`
        assert(config.load());assert(config.currentProfile()=='default')
        assert(config.get('missing',42)==42 and not config.has('missing'))
        assert(config.set('enabled',false));assert(config.has('enabled') and config.get('enabled')==false)
        local source={a={1,2}};assert(config.set('nested',source));source.a[1]=7
        local result=config.get('nested');assert(result.a[1]==1);result.a[1]=9;assert(config.get('nested').a[1]==1)
        assert(config.set('null',json.null));assert(config.has('null') and config.get('null')==json.null)
        assert(not config.useProfile('compact'));assert(config.save());assert(config.useProfile('compact'))
        assert(not config.has('enabled'));assert(config.set('size',16));assert(config.save())
        assert(config.useProfile('default') and config.has('enabled'))
        assert(#config.listProfiles()==2)
        local cyc={};cyc.self=cyc;assert(not pcall(config.set,'cycle',cyc));assert(not config.has('cycle'))
        assert(not pcall(config.set,'large',string.rep('a',262145)));assert(not config.has('large'))
        for _,bad in ipairs({'../x','a/b','a.json',''}) do assert(not pcall(config.useProfile,bad)) end
        print('config passed')
    `);
    await good(`assert(config.load());assert(config.get('nested').a[2]==2);assert(config.useProfile('compact'));assert(config.get('size')==16);print('persistence passed')`);
    await good(`assert(config.load());assert(not config.has('nested'));assert(config.set('other',true));assert(config.save());print('isolation passed')`,'workspace-other');
    const root=path.join(directory,'script-data'),shared=path.join(root,'workspace');
    fs.writeFileSync(path.join(root,'configs',createHash('sha256').update('workspace-main').digest('hex'),'default.json'),'{bad json');
    await good(`assert(config.set('preserved',true));local ok,err=config.load();assert(not ok and err);assert(config.get('preserved'));assert(config.save());print('corruption recovery passed')`);
    const outside=path.join(directory,'outside');fs.mkdirSync(outside);fs.writeFileSync(path.join(outside,'secret'),'outside');fs.symlinkSync(outside,path.join(shared,'escape'),'junction');
    await good(`local value,err=fs.readfile('escape/secret');assert(value==nil and err);assert(not fs.writefile('escape/secret','bad'));assert(not fs.listfiles('escape'));print('junction passed')`);
    assert.equal(fs.readFileSync(path.join(outside,'secret'),'utf8'),'outside');fs.unlinkSync(path.join(shared,'escape'));
    fs.linkSync(path.join(outside,'secret'),path.join(shared,'hardlink'));
    await good(`local value,err=fs.readfile('hardlink');assert(not value and err);assert(not fs.appendfile('hardlink','bad'));print('hardlink passed')`);
    fs.unlinkSync(path.join(shared,'hardlink'));
    const backup=path.join(root,'workspace-backup');fs.renameSync(shared,backup);fs.symlinkSync(outside,shared,'junction');
    await good(`assert(not fs.readfile('secret'));assert(not fs.writefile('secret','changed'));print('root junction passed')`);
    assert.equal(fs.readFileSync(path.join(outside,'secret'),'utf8'),'outside');fs.unlinkSync(shared);fs.renameSync(backup,shared);
    const quota=path.join(shared,'quota-big'),file=fs.openSync(quota,'w');fs.ftruncateSync(file,32*1024*1024);fs.closeSync(file);
    await good(`assert(not fs.writefile('over-quota','x'));assert(not fs.readfile('quota-big'));assert(fs.delfile('quota-big'));assert(fs.writefile('recovered','x'));assert(fs.delfile('recovered'));print('total quota passed')`);
    const entries=path.join(shared,'entries');fs.mkdirSync(entries);for(let i=0;i<511;i++)fs.writeFileSync(path.join(entries,String(i)),'');
    await good(`assert(not fs.writefile('too-many','x'));assert(fs.delfile('entries/0'));assert(fs.writefile('recovered','x'));assert(fs.delfile('recovered'));print('entry quota passed')`);
    for(let i=1;i<511;i++)fs.unlinkSync(path.join(entries,String(i)));fs.rmdirSync(entries);
    await good(`assert(config.load());assert(not config.has('preserved'));assert(config.set('case',true));assert(config.save());print('case isolation passed')`,'Workspace-main');
    await good(`assert(config.set('s',string.rep('x',65528)));assert(config.save());assert(#config.get('s')==65528);print('64 KiB config save passed')`,'workspace-large');
    await good(`assert(config.load());assert(#config.get('s')==65528);assert(not pcall(config.set,'extra',true));print('64 KiB config load passed')`,'workspace-large');
    await good(`local data={};for i=1,80 do data['key'..i]=string.rep('x',500) end;assert(config.set('nested',data));assert(config.save());assert(config.load());assert(#config.get('nested').key80==500);print('large structured config passed')`,'workspace-structured');
    await good(`assert(config.set('stable',1));local started,done=false,false;task.spawn(function() started=true;local ok,err=config.set('large',string.rep('x',4000));assert(not ok and err:find('changed'));done=true end);while not started do task.wait(0) end;assert(config.set('winner',2));while not done do task.wait(0) end;assert(config.get('stable')==1 and config.get('winner')==2 and not config.has('large'));print('concurrent settings passed')`,'workspace-race');
    await good(`local started=false;local child=task.spawn(function() started=true;config.set('cancelled',string.rep('x',4000));error('cancelled serialization resumed') end);while not started do task.wait(0) end;assert(task.cancel(child));assert(config.set('alive',true));assert(not config.has('cancelled') and config.get('alive'));print('cancelled config passed')`,'workspace-cancel');
    const privateRoot=name=>path.join(root,'configs',createHash('sha256').update(name).digest('hex'));
    for(const name of ['workspace-load-race','workspace-profile-race']){fs.mkdirSync(privateRoot(name),{recursive:true});fs.writeFileSync(path.join(privateRoot(name),name.includes('profile')?'compact.json':'default.json'),JSON.stringify({old:'x'.repeat(4000)}));}
    await good(`local started,done=false,false;task.spawn(function() started=true;local ok,err=config.load();assert(not ok and err:find('changed'));done=true end);while not started do task.wait(0) end;assert(config.set('winner',true));while not done do task.wait(0) end;assert(config.get('winner') and not config.has('old'));print('load race passed')`,'workspace-load-race');
    await good(`local started,done=false,false;task.spawn(function() started=true;local ok,err=config.useProfile('compact');assert(not ok and err:find('changed'));done=true end);while not started do task.wait(0) end;assert(config.set('winner',true));while not done do task.wait(0) end;assert(config.currentProfile()=='default' and config.get('winner'));print('profile race passed')`,'workspace-profile-race');
    await good(`for i=1,32 do assert(config.set('k'..i,true)) end;local started,done=false,false;task.spawn(function() started=true;local ok,err=config.save();assert(not ok and err:find('changed'));done=true end);while not started do task.wait(0) end;assert(config.reset());while not done do task.wait(0) end;assert(#config.keys()==0);assert(config.set('winner',true));assert(config.save());assert(config.load());assert(config.get('winner'));print('save race passed')`,'workspace-save-race');
    fs.writeFileSync(path.join(outside,'default.json'),'{"outside":true}');const original=privateRoot('workspace-main'),saved=path.join(root,'config-backup');fs.renameSync(original,saved);fs.symlinkSync(outside,original,'junction');
    await good(`assert(config.set('keep',true));assert(not config.load());assert(config.get('keep'));assert(not config.save());print('private root junction passed')`);
    assert.equal(fs.readFileSync(path.join(outside,'default.json'),'utf8'),'{"outside":true}');fs.unlinkSync(original);fs.renameSync(saved,original);
    const reload=await runtime.reload();assert(reload.ok,JSON.stringify(reload));
    await good(`assert(config.load());assert(config.get('preserved'));print('reload persistence passed')`);
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/workspace-files.lua'),'utf8')+';print("example passed")','workspace-file-example');
    const hud=await runtime.start({documentId:'workspace-hud-example',source:fs.readFileSync(path.resolve(__dirname,'../../../examples/persistent-hud.lua'),'utf8')});assert(hud.ok&&hud.running&&hud.output.includes('Persistent HUD ready'),JSON.stringify(hud));await runtime.stop('workspace-hud-example');let stopped=false;for(let i=0;i<100&&!stopped;i++){for(const event of await runtime.poll())if(event.id===hud.id&&!event.running){assert.equal(event.state,'stopped',event.output);stopped=true;}await new Promise(resolve=>setTimeout(resolve,10));}assert(stopped,'Persistent HUD example did not stop');count++;
    console.log(count+' native workspace/config scenarios passed');
}
module.exports={checkWorkspace};
