const MAGIC = Buffer.from([0,67,70,53]);
const states = ['finished','running','stopped','failed'];
function startPacket(id, source, storage) {
    if(!Number.isInteger(id)||id<=0||id>0xffffffff)throw Error('Invalid script ID');
    if(typeof source!=='string'||Buffer.byteLength(source)>1024*1024)throw Error('Lua source exceeds 1 MiB');
    if(storage){
        if(typeof storage.documentId!=='string'||!/^[\w-]{1,100}$/.test(storage.documentId)||typeof storage.root!=='string'||storage.root.includes('\0')||Buffer.byteLength(storage.root)>1024||!storage.root.length)throw Error('Invalid script storage identity');
        const guarded=storage.memoryLimitMb!==undefined;
        if(guarded&&![4,8,16,32,64].includes(storage.memoryLimitMb))throw Error('Invalid script memory guard');
        const shift=guarded?4:0,header=12+shift,identity=Buffer.from(storage.documentId),root=Buffer.from(storage.root),packet=Buffer.alloc(header+identity.length+root.length+Buffer.byteLength(source));
        MAGIC.copy(packet);packet[4]=guarded?5:3;packet.writeUInt32LE(id,5);if(guarded)packet.writeUInt32LE(storage.memoryLimitMb,9);packet[9+shift]=identity.length;packet.writeUInt16LE(root.length,10+shift);identity.copy(packet,header);root.copy(packet,header+identity.length);packet.write(source,header+identity.length+root.length);return packet;
    }
    const packet=Buffer.alloc(9+Buffer.byteLength(source));MAGIC.copy(packet);packet[4]=1;packet.writeUInt32LE(id,5);packet.write(source,9);return packet;
}
function pollPacket(){return Buffer.concat([MAGIC,Buffer.from([2])]);}
function parseStart(response){
    const body=response.body;
    if(body.length<5||!states[body[4]])throw Error('Invalid script-start reply');
    return {ok:response.ok,id:body.readUInt32LE(0),state:states[body[4]],running:body[4]===1,output:body.subarray(5).toString('utf8')};
}
function parsePoll(response){
    const body=response.body;if(!response.ok)throw Error(body.toString('utf8')||'Script polling failed');
    if(body.length<4||body.readUInt32LE(0)>8)throw Error('Invalid script-status reply');
    const events=[];let offset=4;
    for(let count=body.readUInt32LE(0);count>0;count--){
        if(offset+9>body.length)throw Error('Incomplete script-status reply');
        const id=body.readUInt32LE(offset),state=states[body[offset+4]],length=body.readUInt32LE(offset+5);offset+=9;
        if(!id||!state||offset+length>body.length)throw Error('Invalid script-status record');
        events.push({id,state,running:state==='running',output:body.subarray(offset,offset+length).toString('utf8')});offset+=length;
    }
    if(offset!==body.length)throw Error('Trailing script-status bytes');return events;
}
const profileKinds=['main','task','after','every','tick','key','mouse','world_join','world_leave','other'];
function profilesPacket(){return Buffer.concat([MAGIC,Buffer.from([4])]);}
function parseProfiles(response){
    const body=response.body;if(!response.ok)throw Error('Script profiling unavailable');
    if(body.length<4||body.readUInt32LE(0)>16)throw Error('Invalid script-profile reply');
    let offset=4;const profiles=new Map();
    const uint=()=>{if(offset+4>body.length)throw Error('Incomplete script profile');const value=body.readUInt32LE(offset);offset+=4;return value;};
    const byte=()=>{if(offset>=body.length)throw Error('Incomplete script profile');return body[offset++];};
    const duration=()=>{if(offset+8>body.length)throw Error('Incomplete script profile');const value=body.readDoubleLE(offset);offset+=8;if(!Number.isFinite(value)||value<0)throw Error('Invalid profile duration');return value;};
    for(let count=body.readUInt32LE(0);count>0;count--){
        const id=uint(),memoryBytes=uint(),peakMemoryBytes=uint(),memoryLimitBytes=uint(),calls=uint(),allocationDenials=uint(),totalMs=duration(),maxMs=duration(),tasks=byte(),listeners=byte(),sites=byte();
        if(!id||profiles.has(id)||![4,8,16,32,64].includes(memoryLimitBytes/1048576)||memoryBytes>peakMemoryBytes||peakMemoryBytes>memoryLimitBytes||maxMs>totalMs||tasks>32||listeners>32||sites>33)throw Error('Invalid script-profile record');
        const callbacks=[];
        for(let i=0;i<sites;i++){
            const kind=profileKinds[byte()],line=uint(),calls=uint(),errors=uint(),totalMs=duration(),maxMs=duration(),length=byte();
            if(!kind||errors>calls||maxMs>totalMs||length>80||offset+length>body.length)throw Error('Invalid callback profile');
            const source=body.subarray(offset,offset+length).toString('utf8');offset+=length;callbacks.push({kind,line,calls,errors,totalMs,maxMs,source});
        }
        if(Math.min(callbacks.reduce((sum,site)=>sum+site.calls,0),0xffffffff)!==calls)throw Error('Inconsistent profile samples');
        profiles.set(id,{memoryBytes,peakMemoryBytes,memoryLimitBytes,calls,allocationDenials,totalMs,maxMs,tasks,listeners,callbacks});
    }
    if(offset!==body.length)throw Error('Trailing script-profile bytes');return profiles;
}
module.exports={startPacket,pollPacket,parseStart,parsePoll,profilesPacket,parseProfiles};
