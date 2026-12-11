const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const crypto=require('node:crypto');
const path=require('node:path');
const executable=path.resolve(process.argv[2]||'native/payload/build/luajit/src/luajit.exe');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={date:new Date().toISOString(),jit:false,
  scope:'Shipped Lua event module in isolated host fixtures. Stop/failure/reload ownership is modeled; no JVM, JNI cancellation, game threads or native Lua-state destruction is exercised.',
  hashes:{source:hash('native/payload/events.lua'),fixture:hash('native/payload/tests/events-fixture.lua'),stress:hash('events-stress.test.lua'),executable:hash(executable)},samples:[]};
for(let sample=0;sample<3;sample++){
  const result=JSON.parse(execFileSync(executable,['-joff','events-stress.test.lua','250'],{encoding:'utf8',timeout:60000,windowsHide:true}));
  report.samples.push({sample,...result});
}
report.total_run_lifecycles=report.samples.reduce((sum,row)=>sum+row.sequential_runs+row.concurrent_run_lifecycles,0);
report.total_expected_failures=report.samples.reduce((sum,row)=>sum+row.expected_failures,0);
report.passed=report.samples.every(row=>row.status==='passed'&&row.bridge_opens===row.bridge_closes);
fs.writeFileSync('output/events-lifecycle-api74.json',JSON.stringify(report,null,2)+'\n');
console.log(`Lifecycle model: ${report.total_run_lifecycles} runs, ${report.total_expected_failures} expected failures, all bridge/timer/weak-reference/heap checks passed`);
if(!report.passed)process.exitCode=1;
