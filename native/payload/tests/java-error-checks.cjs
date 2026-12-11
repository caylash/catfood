const assert=require('node:assert/strict');
async function checkJavaErrors(runtime,{errorMode}) {
    const expected=errorMode==='cycle'?'Fixture cause cycle':errorMode==='bad-cause'?'Fixture cause is unavailable':errorMode==='long-chain'?'Fixture wrapped error':'Fixture HUD failure 🐈';
    const caught=await runtime.execute('for i=1,5 do local ok,err=pcall(mc.hud_message,"reject HUD"); assert(not ok); print(err); mc.hud_message("HUD recovered"); assert(mc.fps()==144) end');
    assert(caught.ok,caught.output);assert(caught.output.includes(expected),caught.output);
    assert(!caught.output.includes('ExecutionException')&&!caught.output.includes('InvocationTargetException')&&!caught.output.includes('\ufffd'),caught.output);
    const failed=await runtime.execute('mc.hud_message("reject HUD")');
    assert(!failed.ok&&failed.output.includes(expected)&&failed.output.includes('stack traceback:'),failed.output);
    const recovered=await runtime.execute('mc.hud_message("HUD recovered"); print("recovered")');
    assert(recovered.ok&&recovered.output==='recovered\n',recovered.output);
    console.log('Java root-cause messages, bounded chains, cyclic/throwing causes, Unicode, tracebacks and recovery passed');
}
module.exports={checkJavaErrors};
