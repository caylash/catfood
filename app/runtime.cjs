const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');
const { randomBytes, createHash } = require('node:crypto');
const { startPacket, pollPacket, parseStart, parsePoll, profilesPacket, parseProfiles } = require('./managed-protocol.cjs');

const run = promisify(execFile);
const MAX_SOURCE = 1024 * 1024;
const MAX_REPLY = 64 * 1024;
const EXPECTED_API_VERSION = 78;
const INFO_SOURCE = 'if type(catfood)=="table" and type(catfood.functions)=="function" then local names=catfood.functions(); table.sort(names); print("CATFOOD_INFO",catfood.api_version,catfood.version,table.concat(names,",")) else print("CATFOOD_INFO",1,"legacy","") end';

function parseRuntimeInfo(output) {
    const match = /^CATFOOD_INFO\t(\d+)\t([\w.-]+)\t([\w.,]*)\r?$/m.exec(output);
    if (!match) throw Error('Invalid runtime capability response');
    const apiVersion = Number(match[1]);
    if (!Number.isSafeInteger(apiVersion) || apiVersion < 1) throw Error('Invalid runtime API version');
    return { apiVersion, version: match[2], functions: match[3] ? match[3].split(',') : [], updateNeeded: apiVersion < EXPECTED_API_VERSION };
}

function createRuntime({ app, dialog, window, smoke = false }) {
    const sessionFile = path.join(app.getPath('userData'), 'game-session.json');
    const mapper = app.isPackaged
        ? path.join(process.resourcesPath, 'catfood-mapper.exe')
        : path.join(__dirname, '..', 'native', 'mapper', 'build', 'Release', 'catfood-mapper.exe');
    let session = null;
    let execution = Promise.resolve();
    let reloadOperation=null;
    let apiVersion=0,nextId=randomBytes(4).readUInt32LE(0);
    const scripts=new Map(),documents=new Map();
    const enqueue=operation=>{const result=execution.then(operation);execution=result.catch(()=>{});return result;};
    try {
        const saved = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
        if (Number.isInteger(saved.pid) && saved.pid>0 && /^[0-9a-f]{64}$/.test(saved.key)) session = {pid:saved.pid,key:saved.key,reloads:Number.isInteger(saved.reloads)&&saved.reloads>=0?saved.reloads:0};
    } catch {}

    function execute(source) {
        if(reloadOperation)return Promise.reject(Error('Runtime reload is in progress'));
        return enqueue(()=>executeOne(source));
    }
    async function executeOne(source) {
        if (typeof source !== 'string' || Buffer.byteLength(source) > MAX_SOURCE) throw Error('Lua source exceeds 1 MiB');
        if(source.startsWith('\0CF5'))throw Error('Lua source cannot start with a protocol marker');
        const response=await request(Buffer.from(source,'utf8'));
        return {ok:response.ok,output:response.body.toString('utf8')};
    }
    function request(bytes,control=false) {
        if (!session) return Promise.reject(Error('Attach to Minecraft first'));
        const frame = Buffer.allocUnsafe(32 + 4 + bytes.length);
        Buffer.from(session.key, 'hex').copy(frame, 0);
        frame.writeUInt32LE(bytes.length, 32);
        bytes.copy(frame, 36);
        const pipeName = `\\\\.\\pipe\\catfood-${control?'control-':''}${session.pid}`;
        return new Promise((resolve, reject) => {
            let socket, retryTimer, attempts = 0,transmitted=false;
            const chunks = [];
            let size = 0;
            let done = false;
            const finish = (error, result) => {
                if (done) return;
                done = true;
                clearTimeout(retryTimer);clearTimeout(deadline);
                socket?.destroy();
                if (error) {error.sent=transmitted;reject(error);} else resolve(result);
            };
            const deadline = setTimeout(() => finish(Error('Minecraft did not respond')),5000);
            const connect = () => {
                if(done)return;
                attempts++;
                socket = net.createConnection(pipeName);
                let connected = false;
                socket.on('connect', () => { connected=true;transmitted=true;socket.write(frame); });
                socket.on('error', error => {
                    if(!connected&&['ENOENT','EBUSY'].includes(error.code)&&attempts<20){socket.destroy();retryTimer=setTimeout(connect,25);}
                    else finish(Error(`Minecraft connection failed: ${error.message}`));
                });
                socket.on('data', chunk => {
                chunks.push(chunk); size += chunk.length;
                if (size > MAX_REPLY + 5) return finish(Error('Minecraft response is too large'));
                const response = Buffer.concat(chunks);
                if (response.length < 5) return;
                if (response[0] !== 0 && response[0] !== 1) return finish(Error('Invalid Minecraft response status'));
                const length = response.readUInt32LE(1);
                if (length > MAX_REPLY) return finish(Error('Minecraft response is too large'));
                if (response.length >= 5 + length) finish(null, { ok: response[0] === 1, body: response.subarray(5, 5 + length) });
                });
                socket.on('end', () => finish(Error('Minecraft closed the connection')));
            };
            connect();
        });
    }

    async function describe() {
        const response = await execute(INFO_SOURCE);
        if (!response.ok) throw Error(response.output || 'Runtime capability query failed');
        const info=parseRuntimeInfo(response.output);apiVersion=info.apiVersion;return info;
    }
    async function readProfiles(){
        if(apiVersion<63)return {profiles:new Map()};
        try{return {profiles:parseProfiles(await request(profilesPacket()))};}
        catch(error){return {profiles:new Map(),profileError:error.message};}
    }
    function forget(entry){scripts.delete(entry.id);if(documents.get(entry.documentId)===entry)documents.delete(entry.documentId);}
    async function cancelId(id){const packet=Buffer.alloc(4);packet.writeUInt32LE(id);const response=await request(packet,true);if(!response.ok||response.body.length!==4)throw Error('Invalid Stop acknowledgement');return response.body.readUInt32LE(0);}
    async function start(record){
        if(reloadOperation)throw Error('Runtime reload is in progress');
        if(!record||typeof record.documentId!=='string'||!/^[\w-]{1,100}$/.test(record.documentId))throw Error('Invalid script document');
        startPacket(1,record.source);
        if(!apiVersion)await describe();
        if(reloadOperation)throw Error('Runtime reload is in progress');
        const memoryLimitMb=record.memoryLimitMb===undefined?8:record.memoryLimitMb;
        if(![4,8,16,32,64].includes(memoryLimitMb))throw Error('Invalid script memory guard');
        if(apiVersion<63&&memoryLimitMb!==8)throw Error('Reload the game runtime to change the script memory guard');
        if(apiVersion<5)throw Error('Restart Minecraft and reattach to load persistent-script support');
        const previous=documents.get(record.documentId);
        do{nextId=(nextId+1)>>>0;}while(!nextId||scripts.has(nextId));
        const entry={id:nextId,documentId:record.documentId,name:typeof record.name==='string'?record.name.slice(0,256):record.documentId,version:Number.isSafeInteger(record.version)?record.version:1,cancelled:false,state:'pending'};
        scripts.set(entry.id,entry);documents.set(entry.documentId,entry);
        const priorEvents=[];let submitted=false;
        try{
            if(previous){previous.cancelled=true;await cancelId(previous.id);}
            priorEvents.push(...await poll(),...await poll());
            const result=await enqueue(async()=>{
                if(entry.cancelled)return {ok:true,id:entry.id,state:'stopped',running:false,output:''};
                submitted=true;const result=parseStart(await request(startPacket(entry.id,record.source,apiVersion>=59?{documentId:createHash('sha256').update(record.documentId).digest('hex'),root:path.join(app.getPath('userData'),'script-data'),...(apiVersion>=63?{memoryLimitMb}:{})}:undefined)));
                const {profiles,profileError}=await readProfiles();return {...result,profile:profiles.get(entry.id),profileError};
            });
            if(result.id!==entry.id)throw Error('Script-start ID did not match');
            entry.state=result.state;
            if(!result.running)forget(entry);
            else if(entry.cancelled)await cancelId(entry.id);
            return {...result,priorEvents};
        }catch(error){
            if(!submitted||error.sent===false){forget(entry);return {ok:false,id:entry.id,running:false,state:'failed',output:'',priorEvents,error:error.message};}
            entry.state='unknown';entry.cancelled=true;let requested=false;
            try{await cancelId(entry.id);requested=true;}catch{}
            return {ok:false,id:entry.id,running:true,state:requested?'stopping':'unknown',output:'',priorEvents,error:error.message+(requested?'; unload requested':'; script status is unknown')};
        }
    }
    async function stop(documentId){
        const entry=documents.get(documentId);if(!entry)return {ok:true,requested:false};
        if(reloadOperation){entry.cancelled=true;return {ok:true,requested:true,id:entry.id};}
        entry.cancelled=true;await cancelId(entry.id);return {ok:true,requested:true,id:entry.id};
    }
    async function stopAll(){
        if(reloadOperation)return {ok:true,requested:true};
        if(apiVersion<5&&!scripts.size)return {ok:true,requested:false};
        const pending=[...scripts.values()];for(const entry of pending)entry.cancelled=true;
        for(const entry of pending)await cancelId(entry.id);
        await cancelId(0);return {ok:true,requested:true};
    }
    async function poll(){
        if(reloadOperation)return [];
        if(apiVersion<5)return [];
        return enqueue(async()=>{
            let response;
            try{response=await request(pollPacket());}
            catch(error){
                let alive=true;try{process.kill(session.pid,0);}catch(check){if(check.code==='ESRCH')alive=false;}
                if(alive)throw error;
                const retired=[...scripts.values()].map(entry=>({...entry,state:'stopped',running:false,output:'',reason:'process-exited'}));
                for(const entry of [...scripts.values()]){entry.cancelled=true;forget(entry);}return retired;
            }
            const events=parsePoll(response);
            const {profiles,profileError}=events.length?await readProfiles():{profiles:new Map()};
            const result=events.map(event=>{
                const entry=scripts.get(event.id);const record={...event,profile:profiles.get(event.id),profileError,documentId:entry?.documentId,name:entry?.name||'Script '+event.id,version:entry?.version};
                if(entry&&!event.running)forget(entry);return record;
            });
            for(const event of events)if(event.running&&!scripts.has(event.id))await cancelId(event.id);
            if(!events.length)for(const entry of [...scripts.values()])if(entry.state!=='pending'){result.push({...entry,state:'stopped',running:false,output:''});forget(entry);}
            return result;
        });
    }

    function reload(){
        if(reloadOperation)return Promise.reject(Error('Runtime reload is already in progress'));
        reloadOperation=reloadRuntime().finally(()=>{reloadOperation=null;});return reloadOperation;
    }
    async function reloadRuntime(){
        if(smoke)throw Error('Runtime reload is unavailable in the UI smoke test');
        if(!session)throw Error('Attach to Minecraft first');
        if((session.reloads||0)>=8)throw Error('Eight runtime reloads reached; restart Minecraft to reclaim retired images');
        return enqueue(async()=>{
            const response=await executeOne(INFO_SOURCE);
            if(!response.ok)throw Error(response.output||'Runtime capability query failed');
            const info=parseRuntimeInfo(response.output);apiVersion=info.apiVersion;
            if(apiVersion<8)throw Error('This loaded runtime cannot retire its threads. Restart Minecraft once and attach API 8 to enable future reloads.');
            const owned=[...scripts.values()];for(const entry of owned)entry.cancelled=true;
            let retired=false;
            const scriptEvents=()=>owned.map(entry=>({...entry,state:'stopped',running:false,output:'',reason:'runtime-reloaded'}));
            try{
                const output=await new Promise((resolve,reject)=>{
                    const child=execFile(mapper,['--pid',String(session.pid),'--replace'],{timeout:45000,windowsHide:true},(error,stdout,stderr)=>{
                        retired=new RegExp('^CATFOOD_RETIRED '+session.pid+'\\r?$','m').test(stdout);
                        if(error)reject(Error(stderr.trim()||'Native runtime reload failed'));else resolve(stdout);
                    });
                    child.stdin.on('error',()=>{});child.stdin.end(Buffer.from(session.key,'hex'));
                });
                const match=/^CATFOOD_SESSION (\d+) ([0-9a-f]{64})$/m.exec(output);
                if(!retired||!match||Number(match[1])!==session.pid)throw Error('Replacement did not confirm retirement and return a session');
                session={pid:session.pid,key:match[2],reloads:(session.reloads||0)+1};
                fs.writeFileSync(sessionFile,JSON.stringify(session),'utf8');
                let ready;
                for(let i=0;i<20;i++){try{ready=await executeOne(INFO_SOURCE);if(ready.ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
                if(!ready?.ok)throw Error(ready?.output||'Replacement did not start');
                const runtime=parseRuntimeInfo(ready.output);apiVersion=runtime.apiVersion;
                return {ok:true,pid:session.pid,runtime,scriptEvents:scriptEvents()};
            }catch(error){
                if(retired)error.scriptEvents=scriptEvents();
                else{for(const entry of owned)entry.state='unknown';try{await cancelId(0);}catch{}}
                throw error;
            }finally{if(retired)for(const entry of owned)forget(entry);}
        });
    }

    async function attach() {
        if(reloadOperation)throw Error('Runtime reload is in progress');
        if (smoke) return { ok: false, error: 'Game attachment is unavailable in the UI smoke test' };
        if (!fs.existsSync(mapper)) throw Error('Catfood native mapper is missing; build native/mapper first');
        const command = "$clients = @(Get-Process -Name java,javaw -ErrorAction SilentlyContinue); ConvertTo-Json -InputObject @($clients | Select-Object Id,ProcessName,MainWindowTitle) -Compress; exit 0";
        const { stdout } = await run('powershell.exe', ['-NoProfile', '-Command', command], { timeout: 10000, windowsHide: true });
        const parsed = stdout.trim() ? JSON.parse(stdout) : [];
        const processes = (Array.isArray(parsed) ? parsed : [parsed]).filter(item => Number.isInteger(item.Id) && item.Id > 0).slice(0, 12);
        if (!processes.length) throw Error('No running Minecraft Java process found');
        const choice = await dialog.showMessageBox(window, {
            type: 'question', title: 'Attach Catfood', message: 'Choose Minecraft 1.8.9 Lunar or OneClient',
            detail: 'Catfood will load its in-game DLL into the selected Java process.',
            buttons: [...processes.map(item => `${item.Id} · ${item.MainWindowTitle || item.ProcessName}`), 'Cancel'],
            cancelId: processes.length, noLink: true,
        });
        if (choice.response === processes.length) return { ok: true, cancelled: true };
        const pid = processes[choice.response].Id;
        const scriptEvents=[];
        if(session&&session.pid!==pid&&scripts.size){
            await stopAll();
            for(let i=0;i<8&&scripts.size;i++)scriptEvents.push(...await poll());
            if(scripts.size)throw Error('Previous scripts are still stopping; retry after they finish');
        }
        if (session?.pid === pid) {
            try { return { ok: true, pid, runtime: await describe() }; } catch {}
        }
        const { stdout: output, stderr } = await run(mapper, ['--pid', String(pid)], { timeout: 30000, windowsHide: true });
        const match = /^CATFOOD_SESSION (\d+) ([0-9a-f]{64})$/m.exec(output);
        if (!match || Number(match[1]) !== pid) throw Error(stderr.trim() || 'Mapper did not return a session');
        session = { pid, key: match[2] };
        let ready = false;
        for (let attempt = 0; attempt < 20; attempt++) {
            try { ready = (await execute('')).ok; if (ready) break; } catch {}
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (!ready) throw Error('DLL mapped, but the in-game runtime did not start');
        fs.writeFileSync(sessionFile, JSON.stringify(session), { encoding: 'utf8', flag: 'w' });
        return { ok: true, pid, runtime: await describe(), scriptEvents };
    }

    async function status() {
        if (!session) return { attached: false, pid: null };
        try {
            const runtime = await describe();
            return { attached: true, pid: session.pid, runtime };
        } catch (error) {
            // Keep the session key: a busy or temporarily unavailable runtime can recover.
            return { attached: false, pid: session.pid, error: error.message };
        }
    }
    return { attach, execute, status, describe, start, stop, stopAll, poll, reload, isReloading:()=>!!reloadOperation, waitForReload:()=>reloadOperation||Promise.resolve(), hasManagedScripts:()=>scripts.size>0 };
}

module.exports = { createRuntime, parseRuntimeInfo };
