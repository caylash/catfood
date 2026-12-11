const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const crypto=require('node:crypto');
const os=require('node:os');
const path=require('node:path');
const executable=path.resolve(process.argv[2]||'native/payload/build/luajit/src/luajit.exe');
const control=process.argv[3]||'output/events-api73-control.lua';
const output=process.argv[4]||'output/events-performance-api74.json';
const candidate='native/payload/events.lua';
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const shared=['legacy','mixed_base','dense_base','dense_churn_base','entities_steady','entities_churn','mixed_entities','dense_entities','dense_entities_churn','eight_scripts','dense_sidebar','dense_held'];
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const report={date:new Date().toISOString(),platform:process.platform,arch:process.arch,cpu:os.cpus()[0].model,jit:false,
  scope:'Isolated Lua event workload including fixture mutation and copied snapshot generation; excludes JNI, JVM scheduling, native resource ownership, memory guard enforcement and Minecraft frame time.',
  heap_note:'Observed Lua heap at batch boundaries, not a true peak. Dense fixtures use maximum record counts with short strings, not maximum text lengths. All fixture runs share one process for eight_scripts, rather than separate native Lua states.',
  hashes:{control:hash(control),candidate:hash(candidate),fixture:hash('native/payload/tests/events-fixture.lua'),benchmark:hash('bench-events.lua'),executable:hash(executable)},
  samples:[],checks:[]};
for(const scenario of shared){
  for(let sample=0;sample<3;sample++){
    // Alternate order for paired workloads; every measurement starts a fresh process.
    const variants=shared.includes(scenario)?(sample%2?['candidate','control']:['control','candidate']):['candidate'];
    for(const variant of variants){
      const result=JSON.parse(execFileSync(executable,['-joff','bench-events.lua',variant==='control'?control:candidate,scenario],{encoding:'utf8',timeout:60000,windowsHide:true}));
      report.samples.push({scenario,variant,sample,...result});
    }
  }
  const values=report.samples.filter(row=>row.scenario===scenario&&row.variant==='candidate');
  const mean=median(values.map(row=>row.mean_ms_per_cycle));
  console.log(`${scenario}: ${mean.toFixed(3)} ms/cycle (${values[0].scripts} script(s))`);
  if(shared.includes(scenario)){
    const before=median(report.samples.filter(row=>row.scenario===scenario&&row.variant==='control').map(row=>row.mean_ms_per_cycle));
    const limit=before*1.25+.05;
    report.checks.push({scenario,metric:'existing workload mean time',before,candidate:mean,limit,passed:mean<=limit});
    for(const metric of ['allocated_kib_per_cycle','retained_heap_kib']){
      const before=median(report.samples.filter(row=>row.scenario===scenario&&row.variant==='control').map(row=>row[metric]));
      const candidate=median(values.map(row=>row[metric]));
      const limit=before*1.15+4;
      report.checks.push({scenario,metric,before,candidate,limit,passed:candidate<=limit});
    }
  }
  const limit=scenario.includes('dense')?100:10;
  report.checks.push({scenario,metric:'fixture CPU headroom ms per cycle',candidate:mean,limit,passed:mean<=limit});
}
report.passed=report.checks.every(check=>check.passed);
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
if(!report.passed){console.error('One or more fixture performance budgets failed; see '+output);process.exitCode=1;}
