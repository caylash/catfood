const assert=require('node:assert/strict');
const zlib=require('node:zlib');
const http=require('node:http'),https=require('node:https'),net=require('node:net'),dgram=require('node:dgram');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function checkNetwork(runtime){
    const directory=fs.mkdtempSync(path.join(os.tmpdir(),'catfood-network-'));
    const servers=[],datagrams=[],connections=new Set(),timers=new Set();let serial=0,passed=0;
    const later=(callback,ms)=>{const timer=setTimeout(()=>{timers.delete(timer);callback();},ms);timers.add(timer);};
    const listen=async server=>{servers.push(server);server.on('connection',socket=>{connections.add(socket);socket.on('error',()=>{});socket.on('close',()=>connections.delete(socket));});await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});return server.address().port;};
    const handler=(request,response)=>{
        const chunks=[];request.on('data',chunk=>chunks.push(chunk));request.on('error',()=>{});
        request.on('end',()=>{
            response.setHeader('X-Repeat',['one','two']);response.setHeader('Set-Cookie',['one=1','two=2']);
            if(request.url==='/hang')return;
            if(request.url==='/gzip'||request.url==='/gzip-large'){response.setHeader('Content-Encoding','gzip');response.end(zlib.gzipSync(request.url==='/gzip'?'compressed response':Buffer.alloc(1048577,120)));return;}
            if(request.url==='/many-headers'){for(let i=0;i<130;i++)response.setHeader('X-Field-'+i,'value');response.end('headers');return;}
            if(request.url==='/auth'){response.writeHead(401,{'WWW-Authenticate':'NTLM'});response.end('auth required');return;}
            if(request.url==='/slow-inspect'){later(()=>response.end(JSON.stringify({url:request.url,body:Buffer.concat(chunks).toString('utf8'),marker:request.headers['x-marker']})),120);return;}
            if(request.url==='/slow'){later(()=>response.end('late'),400);return;}
            if(request.url==='/large'){response.setHeader('Content-Length',1048577);response.end(Buffer.alloc(1048577,120));return;}
            if(request.url==='/headers-large'){response.setHeader('X-Large','x'.repeat(40000));response.end('no');return;}
            if(request.url==='/status'){response.writeHead(418,'Teapot');response.end('teapot');return;}
            if(request.url==='/redirect'){response.writeHead(302,{Location:'/'});response.end('redirect');return;}
            if(request.url.startsWith('/inspect')){response.setHeader('Content-Type','application/json');response.end(JSON.stringify({method:request.method,url:request.url,headers:request.headers,body:Buffer.concat(chunks).toString('base64')}));return;}
            response.end(Buffer.concat(chunks).length?Buffer.concat(chunks):'hello network');
        });
    };
    async function create(source){const documentId='network-'+(++serial);const run=await runtime.start({documentId,source});assert(run.ok,run.output||run.error);return {...run,documentId};}
    async function finish(run,timeout=8000){
        let output=run.output||'';const deadline=Date.now()+timeout;
        try{
            if(!run.running)return output;
            while(Date.now()<deadline){
                for(const event of await runtime.poll())if(event.id===run.id){output+=event.output;if(!event.running){assert.equal(event.state,'finished',output);return output;}}
                await delay(10);
            }
            throw Error('Network task did not finish: '+output);
        }finally{await runtime.stop(run.documentId);}
    }
    async function good(label,source,timeout){const output=await finish(await create(source),timeout);assert(output.includes('passed'),label+': '+output);passed++;console.log('Passed network: '+label);return output;}
    try{
        const port=await listen(http.createServer(handler)),base='http://127.0.0.1:'+port;
        const echoPort=await listen(net.createServer({allowHalfOpen:true},socket=>{socket.on('data',data=>socket.write(data));socket.on('end',()=>socket.end());}));
        const linesPort=await listen(net.createServer(socket=>socket.end('first\r\nsecond\nTAIL')));
        const partialPort=await listen(net.createServer(socket=>{socket.write('abc');later(()=>socket.end('def'),300);}));
        const silentPort=await listen(net.createServer(()=>{}));
        const udp=dgram.createSocket('udp4');datagrams.push(udp);udp.on('message',(data,peer)=>udp.send(data,peer.port,peer.address));await new Promise(resolve=>udp.bind(0,'127.0.0.1',resolve));const udpPort=udp.address().port;
        const constants=`local BASE=${JSON.stringify(base)};local ECHO=${echoPort};local LINES=${linesPort};local PARTIAL=${partialPort};local SILENT=${silentPort};local UDP=${udpPort};`;
        const test=(label,source,timeout)=>good(label,constants+source+';print("passed")',timeout);
        await test('GET, headers, duplicate fields and module capabilities',String.raw`assert(require('http')==http and require('socket')==socket);assert(catfood.has('http.get') and catfood.has('socket.tcp'));assert(__catfood_network==nil and not pcall(require,'io'));local r,e=http.get(BASE..'/');assert(r,e);assert(r.status==200 and r.ok and r.body=='hello network' and r.url==BASE..'/');assert(r.headers['x-repeat'][1]=='one' and r.headers['x-repeat'][2]=='two' and r.headers['set-cookie'][2]=='two=2');assert(json.encode(r.headers['x-repeat'])=='["one","two"]')`);
        await test('binary POST and explicit request method',String.raw`local body='a'..string.char(0,255,128)..'b';local r,e=http.post(BASE..'/echo',body,{headers={['Content-Type']='application/octet-stream',['X-Test']={'one','two'}}});assert(r,e);assert(r.body==body);local p,why=http.request({url=BASE..'/inspect?query=1',method='PATCH',body='payload',headers={['X-Custom']='test'}});assert(p,why);local j=json.decode(p.body);assert(j.method=='PATCH' and j.headers['x-custom']=='test' and j.body=='cGF5bG9hZA==')`);
        await test('HTTP status errors are responses and redirects remain explicit',String.raw`local r,e=http.get(BASE..'/status');assert(r,e);assert(r.status==418 and r.body=='teapot' and not r.ok);local moved=http.get(BASE..'/redirect');assert(moved.status==302 and moved.headers.location=='/' and moved.body=='redirect')`);
        await test('query-only URLs, fragments and HEAD',String.raw`local r,e=http.get(BASE..'?a=1#local');assert(r,e);local parsed=http.get(BASE..'/inspect?x=1#local');assert(json.decode(parsed.body).url=='/inspect?x=1');local head,why=http.request({url=BASE..'/large',method='HEAD'});assert(head,why);assert(head.status==200 and head.body=='')`);
        await test('URL, request/header injection and type validation',String.raw`local function invalid(o) assert(not pcall(http.request,o)) end;for _,url in ipairs({'file:///x','http://','http://user:pass@127.0.0.1/','http://@127.0.0.1/','http://127.0.0.1/\r\nX: y','http://127.0.0.1/'..string.char(0),'http://127.0.0.1/'..string.char(255)}) do invalid({url=url}) end;for _,o in ipairs({{url=BASE,timeout=0},{url=BASE,timeout=61},{url=BASE,timeout=0/0},{url=BASE,body={}},{url=BASE,method='GET\r\nX'},{url=BASE,method='GET'..string.char(0)},{url=BASE,unknown=true},{url=BASE,body=string.rep('x',1048577)}}) do invalid(o) end;for _,headers in ipairs({{Bad='x\r\nInjected: y'},{['Bad\nKey']='x'},{['Bad'..string.char(0)]='x'},{Host='elsewhere'},{['Content-Length']='2'},{X={}},{X={one='x'}},{X=false},{X=string.rep('x',8193)}}) do invalid({url=BASE,headers=headers}) end;assert(not pcall(http.get,BASE,{method='POST'}));assert(not pcall(http.post,BASE,{}));assert(http.get(BASE).status==200)`);
        await test('HTTP deadlines and decoded-size boundaries',String.raw`local r,e=http.get(BASE..'/slow',{timeout=.03});assert(r==nil and e=='timeout',tostring(e));local big,why=http.get(BASE..'/large');assert(big==nil and why=='response body too large',tostring(why));local h,problem=http.get(BASE..'/headers-large');assert(h==nil and problem=='response headers too large',tostring(problem));assert(http.get(BASE).ok)`);
        await test('gzip decoding and inflated size limits',String.raw`local r,e=http.get(BASE..'/gzip');assert(r,e);assert(r.body=='compressed response');local huge,why=http.get(BASE..'/gzip-large');assert(huge==nil and why=='response body too large',tostring(why))`);
        await test('response conversion failures release operation slots',String.raw`for i=1,12 do local r,e=http.get(BASE..'/many-headers');assert(r==nil and type(e)=='string') end;assert(http.get(BASE).ok)`);
        await test('no ambient cookies or automatic Windows authentication',String.raw`assert(http.get(BASE).ok);local r,e=http.get(BASE..'/inspect',{headers={Authorization='Bearer fixture'}});assert(r,e);local data=json.decode(r.body);assert(data.headers.cookie==nil and data.headers.authorization=='Bearer fixture');local auth=http.get(BASE..'/auth');assert(auth.status==401)`);
        await test('Unicode URL encoding and case-insensitive scheme',String.raw`local r,e=http.get(BASE:gsub('^http','HTTP')..'/inspect/'..utf8.char(0x732b));assert(r,e);assert(json.decode(r.body).url=='/inspect/%E7%8C%AB')`);
        await test('request options are captured before yielding',String.raw`local options={url=BASE..'/slow-inspect',method='POST',body='original',headers={['X-Marker']='original'}};local result,problem,started;task.spawn(function() started=true;result,problem=http.request(options) end);while not started do task.wait(.01) end;options.url=BASE..'/changed';options.body='changed';options.headers['X-Marker']='changed';while result==nil and problem==nil do task.wait(.01) end;assert(result,problem);local echoed=json.decode(result.body);assert(result.url==BASE..'/slow-inspect' and echoed.url=='/slow-inspect' and echoed.body=='original' and echoed.marker=='original')`);
        await test('TCP binary echo, endpoint metadata, indices and half-close',String.raw`local s=assert(socket.tcp());assert(s:settimeout(1)==1 and s:gettimeout()==1);assert(s:connect('localhost',ECHO));local ip,p,f=s:getpeername();assert(ip=='127.0.0.1' and p==ECHO and f=='inet');local own,localport=s:getsockname();assert(own=='127.0.0.1' and localport>0);assert(s:send('xa'..string.char(0,255)..'by',2,5)==5);assert(s:receive(4)=='a'..string.char(0,255)..'b');assert(s:shutdown('send'));assert(s:receive('*a')=='');assert(s:close()==1 and s:close()==1)`);
        await test('TCP line buffering, select, exact reads and EOF',String.raw`local s=assert(socket.tcp());assert(s:connect('127.0.0.1',LINES));assert(s:receive()=='first');local read,write=socket.select({s},{s},1);assert(read[1]==s and write[1]==s);assert(s:receive('*l')=='second');assert(s:receive(3)=='TAI');assert(s:receive('*a')=='L');local value,err,partial=s:receive(1);assert(value==nil and err=='closed' and partial=='');s:close();local r,w,e=socket.select({}, {},0);assert(#r==0 and #w==0 and e=='timeout')`);
        await test('TCP timeout returns partial bytes and can recover',String.raw`local s=assert(socket.tcp());s:settimeout(.05);assert(s:connect('127.0.0.1',PARTIAL));local v,e,partial=s:receive(5);assert(v==nil and e=='timeout' and partial=='abc',tostring(e)..':'..tostring(partial));task.wait(.35);s:settimeout(1);assert(s:receive('*a')=='def');s:close()`);
        await test('select snapshots its input arrays',String.raw`local s=assert(socket.tcp());assert(s:connect('127.0.0.1',ECHO));local inputs={s};local waiting=false;task.spawn(function() while not waiting do task.wait(.01) end;inputs[1]=nil;assert(s:send('ready')) end);waiting=true;local ready,_,why=socket.select(inputs,{},1);assert(ready and ready[1]==s,tostring(why));assert(s:receive(5)=='ready');s:close()`);
        await test('TCP bind/listen/accept and cooperative server tasks',String.raw`local server=assert(socket.tcp());assert(server:bind('127.0.0.1',0));assert(server:listen(4));local _,p=server:getsockname();task.spawn(function() local accepted=assert(server:accept());assert(accepted:receive()=='client');assert(accepted:send('server\n'));accepted:close();server:close() end);local client=assert(socket.tcp());assert(client:connect('127.0.0.1',p));assert(client:send('client\n'));assert(client:receive()=='server');client:close()`);
        await test('concurrent TCP read/write and task cancellation',String.raw`local s=assert(socket.tcp());assert(s:connect('127.0.0.1',ECHO));task.spawn(function() for i=1,3 do assert(s:send('x'));task.wait(.01) end;assert(s:shutdown('send')) end);assert(s:receive('*a')=='xxx');s:close();local idle=assert(socket.tcp());assert(idle:connect('127.0.0.1',SILENT));local started=false;local child=task.spawn(function() started=true;idle:receive(1);error('cancelled read resumed') end);while not started do task.wait(.01) end;local v,e=idle:receive(1);assert(v==nil and e=='operation in progress');assert(task.cancel(child));local v,e=idle:receive(1);assert(v==nil and e=='closed');idle:close()`);
        await test('UDP hostname resolution, binary/empty datagrams and peer names',String.raw`local u=assert(socket.udp());assert(u:setsockname('127.0.0.1',0));local ip,p,f=u:getsockname();assert(ip=='127.0.0.1' and p>0 and f=='inet');local body='u'..string.char(0,255);assert(u:sendto(body,'localhost',UDP)==#body);local r,from,port=u:receivefrom();assert(r==body and from=='127.0.0.1' and port==UDP);assert(u:setpeername('127.0.0.1',UDP));assert(u:send('')==0 and u:receive()=='');local peer,peerport=u:getpeername();assert(peer=='127.0.0.1' and peerport==UDP);u:close()`);
        await test('UDP truncation and nonblocking timeout',String.raw`local u=assert(socket.udp());assert(u:sendto('123456789','127.0.0.1',UDP)==9);assert(u:receive(4)=='1234');u:settimeout(0);local value,why=u:receivefrom();assert(value==nil and why=='timeout');u:close()`);
        await test('socket validation, limits, collection and immediate close',String.raw`for _,bad in ipairs({-1,0/0,61,false}) do local s=assert(socket.tcp());assert(not pcall(s.settimeout,s,bad));s:close() end;local s=assert(socket.tcp());assert(not pcall(s.connect,s,'*',80) and not pcall(s.connect,s,'localhost',0));assert(not pcall(s.receive,s,'bad') and not pcall(s.send,s,{}));s:close();assert(not pcall(socket.select,false,{},0));local sockets={};for i=1,8 do sockets[i]=assert(socket.tcp()) end;local extra,why=socket.tcp();assert(extra==nil and why=='socket limit reached');for _,value in ipairs(sockets) do value:close() end;sockets=nil;collectgarbage('collect');local again=assert(socket.udp());again:close()`);
        await test('DNS deadline is cancellable',String.raw`local s=assert(socket.tcp());s:settimeout(.1);local ok,err=s:connect('catfood-does-not-exist.invalid',80);assert(ok==nil and type(err)=='string');s:close()`);
        // A real local self-signed certificate checks that TLS validation cannot be disabled.
        const tls=https.createServer({key:fs.readFileSync(path.join(__dirname,'fixtures/network-test-key.pem')),cert:fs.readFileSync(path.join(__dirname,'fixtures/network-test-cert.pem'))},handler);tls.on('tlsClientError',()=>{});const tlsPort=await listen(tls);
        await test('HTTPS rejects an untrusted certificate',String.raw`local r,e=http.get('https://127.0.0.1:${tlsPort}/',{timeout=3});assert(r==nil and e=='TLS certificate validation failed',tostring(e));assert(not pcall(http.request,{url=BASE,insecure=true}))`);
        // IPv6 is an OS capability; only skip when the loopback family is unavailable.
        const echo6=net.createServer({allowHalfOpen:true},socket=>{socket.on('data',data=>socket.write(data));socket.on('end',()=>socket.end());});
        let port6;
        try{await new Promise((resolve,reject)=>{echo6.once('error',reject);echo6.listen(0,'::1',resolve);});port6=echo6.address().port;servers.push(echo6);echo6.on('connection',socket=>{connections.add(socket);socket.on('error',()=>{});socket.on('close',()=>connections.delete(socket));});}
        catch(error){if(!['EAFNOSUPPORT','EADDRNOTAVAIL'].includes(error.code))throw error;}
        if(port6)await test('IPv6 TCP',String.raw`local s=assert(socket.tcp('inet6'));assert(s:connect('::1',${port6}));assert(s:send('ipv6')==4 and s:receive(4)=='ipv6');local ip,p,f=s:getpeername();assert(ip=='::1' and p==${port6} and f=='inet6');s:close()`);
        await test('closed socket partial-result conventions',String.raw`local s=assert(socket.tcp());s:close();local v,e,p=s:send('x');assert(v==nil and e=='closed' and p==0);local r,why,partial=s:receive(1);assert(r==nil and why=='closed' and partial=='')`);
        await good('self-contained TCP/UDP example',fs.readFileSync(path.resolve(__dirname,'../../../examples/socket-loopback.lua'),'utf8'));
        const pending=await create(`local r,e=http.get(${JSON.stringify(base+'/hang')},{timeout=5});error('Stopped HTTP resumed')`);
        await delay(100);
        const concurrent=await create('print("parallel passed")');assert((await finish(concurrent)).includes('parallel passed'));
        await runtime.stop(pending.documentId);let stopped=false;const stopDeadline=Date.now()+3000;
        while(Date.now()<stopDeadline&&!stopped){for(const event of await runtime.poll())if(event.id===pending.id&&!event.running){assert.equal(event.state,'stopped',event.output);stopped=true;}await delay(10);}assert(stopped,'Stop did not cancel HTTP');passed++;console.log('Passed network: parallel script progress and HTTP Stop');
        await test('HTTP task cancellation and operation limit recovery',String.raw`local jobs={};local limited=0;for i=1,9 do jobs[i]=task.spawn(function() local r,e=http.get(BASE..'/hang',{timeout=5});if e=='network operation limit reached' then limited=limited+1 else error('Cancelled HTTP resumed') end end) end;task.wait(.15);assert(limited==1,tostring(limited));for _,job in ipairs(jobs) do task.cancel(job) end;task.wait(.05);assert(http.get(BASE).ok)`);
        const retiring=await create(`http.get(${JSON.stringify(base+'/hang')},{timeout=5});error('Retired HTTP resumed')`);await delay(50);
        const reload=await runtime.reload();assert(reload.ok,JSON.stringify(reload));
        await test('runtime replacement closes pending network work',String.raw`assert(catfood.api_version==78);assert(http.get(BASE).ok);local s=assert(socket.tcp());assert(s:connect('127.0.0.1',ECHO));assert(s:send('fresh')==5 and s:receive(5)=='fresh');s:close()`);
        if(process.argv.includes('--network-external'))await good('trusted public HTTPS',String.raw`local r,e=http.get('https://example.com/',{timeout=15});assert(r,e);assert(r.status==200 and #r.body>0);print('HTTPS passed')`,20000);
        console.log(passed+' real network scenarios passed');
    }finally{
        await runtime.stopAll().catch(()=>{});
        for(const timer of timers)clearTimeout(timer);
        for(const connection of connections)connection.destroy();
        for(const server of servers){server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
        for(const socket of datagrams)await new Promise(resolve=>socket.close(resolve));
        if(fs.realpathSync(directory).startsWith(fs.realpathSync(os.tmpdir())+path.sep))fs.rmSync(directory,{recursive:true,force:true});
    }
}
module.exports={checkNetwork};
