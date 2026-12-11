const assert = require('node:assert/strict');

async function checkWorld(runtime, { menu, noWorld, stallTasks, changedPlayer, worldMode }) {
    const good = async source => {
        const result = await runtime.execute(source);
        assert(result.ok, result.output);
        return result;
    };
    await good('for _,p in ipairs({{-30000001,0,0},{30000000,0,0},{0,-1,0},{0,256,0},{0,0,-30000001},{0,0,30000000},{0.5,0,0},{0,0.5,0},{0,0,0.5},{math.huge,0,0},{0,0/0,0},{0,0,-math.huge}}) do local ok=pcall(mc.block,unpack(p)); assert(not ok) end; assert(not pcall(mc.block,nil,0,0)); assert(not pcall(mc.block,false,0,0)); assert(not pcall(mc.block,"bad",0,0))');
    await good('for _,distance in ipairs({0,-1,129,128.001,math.huge,-math.huge,0/0,false,"bad",{}}) do assert(not pcall(mc.target_block,distance)) end');
    if (menu) {
        await good('assert(mc.block(0,64,0)==nil); assert(mc.target_block()==nil); assert(mc.block_position()==nil)');
        return;
    }
    await good('local p=mc.block_position(); assert(p.x==12 and p.y==64 and p.z==-8); mc.position=function() return {x=-0.1,y=-2.5,z=0} end; local other=mc.block_position(); assert(other.x==-1 and other.y==-3 and other.z==0)');
    if (noWorld) {
        await good('assert(mc.block(0,64,0)==nil); assert(mc.target_block()==nil)');
        return;
    }
    if (stallTasks || changedPlayer || worldMode === 'changed' || worldMode === 'broken' || worldMode === 'long-error') {
        await good('local ok,err=pcall(mc.block,12,63,-8); assert(not ok and err:find("failed or timed out")); assert(mc.health()==18.5)');
        await good('local ok,err=pcall(mc.target_block); assert(not ok and err:find("failed or timed out")); assert(mc.health()==18.5)');
        const reason=stallTasks?'TimeoutException':changedPlayer?'player changed':worldMode==='changed'?'world changed':worldMode==='long-error'?'Expected long failure':'Expected world failure 🐈';
        const response=await good('local ok,err=pcall(mc.block,12,63,-8); assert(not ok); print(err)');
        assert(response.output.includes(reason),response.output);
        assert(!response.output.includes('\ufffd'),response.output);
        assert(Buffer.byteLength(response.output)<1200,response.output);
        if(worldMode==='long-error')assert(response.output.trimEnd().endsWith('...'),response.output);
        return;
    }
    await good('assert(mc.block(999,64,0)==nil)');
    if (worldMode === 'unloaded') {
        await good('assert(mc.block(12,63,-8)==nil); assert(mc.target_block()==nil)');
        return;
    }
    if (worldMode === 'bad-name' || worldMode === 'bad-meta') {
        const expected=worldMode==='bad-name'?'decode block name':'Expected metadata failure';
        await good('local ok,err=pcall(mc.block,12,63,-8); assert(not ok and err:find("'+expected+'",1,true)); assert(mc.health()==18.5)');
    } else {
        await good('local b=mc.block(12,63,-8); assert(b.x==12 and b.y==63 and b.z==-8); assert(b.id==1 and b.metadata==3 and b.name=="tile.stone"); assert(json.decode(json.encode(b)).id==1); local air=mc.block(0,0,0); assert(air.id==0 and air.metadata==0 and air.name=="tile.air"); local edge=mc.block(-30000000,255,29999999); assert(edge.x==-30000000 and edge.y==255 and edge.z==29999999)');
    }
    await good('assert(mc.target_block(0.25)==nil)');
    if (worldMode === 'miss' || worldMode === 'entity') {
        await good('assert(mc.target_block()==nil); assert(mc.target_block(128)==nil)');
    } else {
        await good('for _,distance in ipairs({5,128}) do local hit=mc.target_block(distance); assert(hit.x==12 and hit.y==63 and hit.z==-8) end; assert(mc.target_block().y==63)');
    }
}

module.exports = { checkWorld };
