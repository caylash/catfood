const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {once}=require('node:events');
const {randomBytes}=require('node:crypto');
const {createRuntime}=require('./runtime.cjs');
async function main(){
    const directory=fs.mkdtempSync(path.join(os.tmpdir(),'catfood-profile-wire-')),pid=process.pid+1000000,key=randomBytes(32);
    fs.writeFileSync(path.join(directory,'game-session.json'),JSON.stringify({pid,key:key.toString('hex')}));
    let active=0,apiVersion=63,malformed=false,profileRequests=0,lastBudget=0,lastOpcode=0;
    const server=net.createServer(socket=>{
        let input=Buffer.alloc(0),handled=false;socket.on('error',()=>{});
        socket.on('data',chunk=>{
            input=Buffer.concat([input,chunk]);if(handled||input.length<36||input.length<36+input.readUInt32LE(32))return;handled=true;
            assert(input.subarray(0,32).equals(key));const command=input.subarray(36);let body,ok=true;
            if(command[0]!==0)body=Buffer.from('CATFOOD_INFO\t'+apiVersion+'\t0.'+apiVersion+'.0\tmc.health\n');
            else if(command[4]===3||command[4]===5){lastOpcode=command[4];lastBudget=lastOpcode===5?command.readUInt32LE(9):8;active=command.readUInt32LE(5);body=Buffer.alloc(10);body.writeUInt32LE(active);body[4]=1;body.write('hello',5);}
            else if(command[4]===4){profileRequests++;ok=malformed;body=malformed?Buffer.alloc(3):Buffer.from('profiling unavailable');}
            else if(command[4]===2){body=Buffer.alloc(active?17:4);body.writeUInt32LE(active?1:0);if(active){body.writeUInt32LE(active,4);body[8]=0;body.writeUInt32LE(4,9);body.write('done',13);active=0;}}
            else throw Error('Unexpected command '+command[4]);
            const frame=Buffer.alloc(5+body.length);frame[0]=ok?1:0;frame.writeUInt32LE(body.length,1);body.copy(frame,5);socket.end(frame);
        });
    });
    try{
        server.listen('\\\\.\\pipe\\catfood-'+pid);await once(server,'listening');
        const runtime=createRuntime({app:{getPath:()=>directory,isPackaged:false}});
        for(const budget of [16,64]){
            const run=await runtime.start({documentId:'profile-wire',source:'print(1)',memoryLimitMb:budget});assert(run.ok&&run.running);assert.equal(run.output,'hello');assert.equal(lastOpcode,5);assert.equal(lastBudget,budget);assert(run.profileError);assert.equal(run.profile,undefined);
            const [event]=await runtime.poll();assert.equal(event.id,run.id);assert.equal(event.documentId,'profile-wire');assert.equal(event.output,'done');assert.equal(event.state,'finished');assert(event.profileError);assert.deepEqual(await runtime.poll(),[]);malformed=true;
        }
        apiVersion=62;await runtime.describe();const before=profileRequests;
        const legacy=await runtime.start({documentId:'legacy',source:'print(1)'});assert(legacy.ok&&legacy.running);assert.equal(lastOpcode,3);assert.equal(lastBudget,8);
        await assert.rejects(runtime.start({documentId:'legacy',source:'error(1)',memoryLimitMb:16}),/Reload/);assert.equal(active,legacy.id);
        assert.equal((await runtime.poll())[0].id,legacy.id);assert.equal(profileRequests,before);
        console.log('Profiling failures preserve output/lifecycle; memory settings and older runtimes remain compatible');
    }finally{
        await new Promise(resolve=>server.close(resolve));
        const root=fs.realpathSync(directory),temp=fs.realpathSync(os.tmpdir());if(root.startsWith(temp+path.sep))fs.rmSync(root,{recursive:true,force:true});
    }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
