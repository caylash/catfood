const assert = require('node:assert/strict');

async function checkActions(runtime, { menu, stallTasks, changedPlayer }) {
    const good = async source => {
        const result = await runtime.execute(source);
        assert(result.ok, result.output);
    };
    await good('for _,slot in ipairs({-1,9,0.5,math.huge,-math.huge,0/0,"bad",false,{}}) do local ok=pcall(mc.select_slot,slot); assert(not ok) end');
    await good('for _,text in ipairs({"",string.char(0),string.char(255),string.rep("x",4097),"local "..string.rep("🐈",2046)}) do local ok=pcall(mc.local_message,text); assert(not ok) end');
    if (menu) {
        await good('local ok,err=pcall(mc.select_slot,0); assert(not ok and err:find("player is unavailable")); local ok2,err2=pcall(mc.local_message,"local menu"); assert(not ok2 and err2:find("player is unavailable"))');
        return;
    }
    if (stallTasks || changedPlayer) {
        await good('local ok,err=pcall(mc.select_slot,8); assert(not ok and err:find("failed or timed out")); assert(mc.selected_slot()==0)');
        await good('local ok,err=pcall(mc.local_message,"local queued"); assert(not ok and err:find("failed or timed out")); assert(mc.health()==18.5)');
        return;
    }
    await good('local previous=mc.selected_slot(); for _,slot in ipairs({0,8,3}) do mc.select_slot(slot); assert(mc.selected_slot()==slot) end; mc.select_slot(previous); assert(mc.selected_slot()==previous)');
    await good('mc.local_message("local hello 🐈\\nsecond line"); mc.local_message("local "..string.rep("x",4090)); mc.local_message("local "..string.rep("🐈",2045))');
    await good('local ok,err=pcall(mc.local_message,"reject local"); assert(not ok and err:find("failed or timed out")); mc.local_message("local recovered"); assert(mc.health()==18.5)');
}

module.exports = { checkActions };
