const assert=require('node:assert/strict');
async function checkTypeIdentity(runtime,{menu,noWorld,typeMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    if(menu||noWorld){await good('assert(mc.block(12,64,-8)==nil and mc.mobs()==nil and mc.target_entity()==nil)');return;}
    if(['broken','bad-name'].includes(typeMode)){
        await good('for _,fn in ipairs({function() return mc.block(12,64,-8) end,mc.mobs,mc.target_entity}) do local ok,err=pcall(fn); assert(not ok and type(err)=="string"); assert(mc.health()==18.5) end');return;
    }
    if(typeMode==='unregistered')await good('assert(not pcall(mc.block,12,64,-8))');
    else await good(`local block=mc.block(12,64,-8);assert(block.registry_name=="${typeMode==='modded'?'catfoodtest:stone':'minecraft:stone'}" and block.id==${typeMode==='modded'?9000:1});assert(mc.block(12,0,-8).registry_name=="minecraft:air")`);
    await good(`local function check(entity)
        assert(type(entity.class_name)=="string" and #entity.class_name>0)
        ${typeMode==='unregistered'?'assert(entity.type_name==nil)':'assert(entity.type_name=="'+(typeMode==='modded'?'catfoodtest.CustomMob':'Pig')+'")'}
    end
    for _,mob in ipairs(mc.mobs()) do check(mob) end
    check(mc.target_entity())
    for _,other in ipairs(mc.players()) do assert(other.type_name==nil and type(other.class_name)=="string") end`);
    console.log('Block registry names, game-provided entity labels, modded identifiers and unregistered-class fallback passed');
}
module.exports={checkTypeIdentity};
