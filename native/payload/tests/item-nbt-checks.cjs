const assert=require('node:assert/strict');
async function checkItemNbt(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,nbtMode,emptyHand,cursorMode}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,source in ipairs({false,{},123,"bad","held"..string.char(0)}) do assert(not pcall(mc.item_nbt,source)) end; for _,slot in ipairs({-1,36,.5,math.huge,0/0,false,{}}) do assert(not pcall(mc.item_nbt,"inventory",slot)) end; assert(not pcall(mc.item_nbt,"armor",4)); assert(not pcall(mc.item_nbt,"inventory")); assert(not pcall(mc.item_nbt,"cursor",0)); assert(not pcall(mc.item_nbt,"held",0))');
    if(menu||noWorld){await good('assert(mc.item_nbt()==nil and mc.item_nbt("inventory",0)==nil and mc.item_nbt("armor",0)==nil and mc.item_nbt("cursor")==nil)');return;}
    if(stallTasks||changedPlayer||worldMode==='changed'||nbtMode&&!['full','empty'].includes(nbtMode)){
        const reason={cycle:'Cyclic NBT',depth:'depth limit', 'huge-array':'node limit','huge-list':'node limit','huge-compound':'node limit','huge-string':'string limit','huge-keys':'text limit','large-text':'text limit','bad-unicode':'Invalid NBT Unicode',missing:'Missing NBT tag',unknown:'Unsupported NBT tag',broken:'Fixture NBT read failed','bad-root':'root is not a compound'}[nbtMode];
        await good(`local ok,err=pcall(mc.item_nbt); assert(not ok and type(err)=="string"); ${reason?'assert(err:find('+JSON.stringify(reason)+',1,true),err);':''} assert(mc.health()==18.5)`);return;
    }
    if(!nbtMode){await good('assert(mc.item_nbt()==nil and mc.item_nbt("inventory",0)==nil and mc.item_nbt("armor",0)==nil)');return;}
    if(nbtMode==='empty'){await good('local nbt=mc.item_nbt(); assert(nbt.type=="compound" and next(nbt.value)==nil); assert(json.encode(nbt.value)=="{}")');return;}
    const check=`local function check(nbt,damage)
        assert(nbt.type=="compound")
        assert(minecraft.nbt_get(nbt,{"ench",1,"lvl"}).value==5)
        assert(minecraft.nbt_get(nbt,{"long"}).value=="9223372036854775807")
        assert(minecraft.nbt_get(nbt,{"ench",99,"lvl"})==nil)
        local v=nbt.value
        assert(v.byte.type=="byte" and v.byte.value==-128)
        assert(v.short.type=="short" and v.short.value==32767)
        assert(v.int.type=="int" and v.int.value==-2147483648)
        assert(v.long.type=="long" and v.long.value=="9223372036854775807")
        assert(v.negative_long.value=="-9223372036854775808")
        assert(v.float.type=="float" and v.float.value==1.25 and v.double.value==-2.5)
        assert(v.nan.value=="NaN" and v.infinity.value=="Infinity")
        assert(v.bytes.type=="byte_array" and json.encode(v.bytes.value)=="[-128,0,127]")
        assert(v.ints.type=="int_array" and v.ints.value[1]==-2147483648 and v.ints.value[3]==2147483647)
        assert(v.stack_damage.value==damage)
        assert(v.text.value=='Mod 🐈 "quoted"\\\\\\n'..string.char(0))
        assert(v.ench.type=="list" and v.ench.value[1].value.id.value==16 and v.ench.value[1].value.lvl.value==5)
        assert(json.encode(v.empty_list.value)=="[]" and json.encode(v.empty_compound.value)=="{}")
        assert(v["end"].type=="end" and json.is_null(v["end"].value))
        assert(json.encode(v.empty_bytes.value)=="[]" and json.encode(v.empty_ints.value)=="[]")
    end
    `;
    for(const source of [
        emptyHand?'assert(mc.item_nbt()==nil)':'check(mc.item_nbt(),7)',
        'check(mc.item_nbt("inventory",35),7); assert(mc.item_nbt("inventory",1)==nil)',
        'check(mc.item_nbt("armor",0),7); assert(mc.item_nbt("armor",1)==nil)',
        cursorMode?'check(mc.item_nbt("cursor"),'+(cursorMode==='stack'?7:17)+')':'assert(mc.item_nbt("cursor")==nil)',
        'local copied=mc.item_nbt("inventory",0); copied.value.long.value="changed"; check(mc.item_nbt("inventory",0),7)',
        'assert(json.decode(json.encode(mc.item_nbt("inventory",0))).value.long.value=="9223372036854775807")'
    ])await good(check+source);
    console.log('Typed item NBT, source selection, exact longs, numeric arrays, Unicode, enchantments and copy isolation passed');
}
module.exports={checkItemNbt};
