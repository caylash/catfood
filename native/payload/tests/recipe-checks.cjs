const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
async function checkRecipes(runtime,command,{menu=false,profile}={}){
    let passed=0;const forge=profile!=='lunar',total=forge?9:7;
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output);passed++;return run;};
    await good(`assert(catfood.api_version==78 and catfood.has('mc.recipes'));local r,total=mc.recipes();assert(#r==${total} and total==${total});local s=r[1];assert(s.index==1 and s.kind=='shaped' and s.supported and s.width==1 and s.height==2 and s.mirrored);assert(s.output.registry_name=='minecraft:stick' and s.output.count==4 and s.output.id==280);assert(#s.ingredients==2 and s.ingredients[1].slot==1 and s.ingredients[1].count==1);assert(s.ingredients[1].options[1].damage==32767 and s.ingredients[1].options[1].wildcard and s.ingredients[1].options[1].registry_name=='minecraft:planks');assert(r[2].kind=='shapeless' and r[2].width==nil and #r[2].ingredients==2);assert(r[2].output.damage==3 and r[2].output.count==2);assert(r[3].ingredients[1].slot==1 and r[3].ingredients[2].slot==4)`);
    await good(`local a,n=mc.recipes('mod:widget',1,1);assert(#a==1 and a[1].index==3 and n==${forge?7:5});local b,t=mc.recipes('minecraft:stick');assert(#b==1 and t==1);assert(json.encode(mc.recipes('missing:item'))=='[]');local c,total=mc.recipes(nil,128,65536);assert(#c==0 and total==${total});assert(#mc.recipes('',1)==1)`);
    await good(`local r=mc.recipes();r[1].ingredients[1].options[1].registry_name='changed';r[1].output.count=100;assert(mc.recipes()[1].ingredients[1].options[1].registry_name=='minecraft:planks' and mc.recipes()[1].output.count==4)`);
    await good(`local r=mc.recipes();local custom,dynamic=0,0;for _,recipe in ipairs(r)do if not recipe.supported then assert(recipe.ingredients==nil);if recipe.reason=='custom_recipe'then custom=custom+1 elseif recipe.reason=='dynamic_output'then dynamic=dynamic+1 end end end;assert(custom==2 and dynamic==2)`);
    if(forge)await good(`local r=mc.recipes();assert(r[4].kind=='shaped' and r[4].mirrored==false and #r[4].ingredients[1].options==2);assert(r[5].kind=='shapeless');local available={{slot=0,registry_name='mod:a',damage=0,count=1},{slot=1,registry_name='mod:b',damage=0,count=1}};assert(minecraft.recipe_plan(r[4],2,available).craftable and minecraft.recipe_capacity(r[5],available).produced==2)`);
    await good(`for _,args in ipairs({{false},{12},{{}}, {'diamond'},{':bad'},{'bad:'},{'a:'..string.char(0)}, {'a:'..string.char(255)},{string.rep('a',257)..':b'},{nil,'64'},{nil,64,'0'},{nil,0},{nil,129},{nil,-1},{nil,.5},{nil,math.huge},{nil,64,-1},{nil,64,65537},{nil,64,.5}})do local ok,err=pcall(mc.recipes,args[1],args[2],args[3]);assert(not ok and type(err)=='string')end`);
    await good(fs.readFileSync(path.resolve(__dirname,'../../../recipe-planner.test.lua'),'utf8').split('-- Compare the flow allocator')[0]);
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/recipes.lua'),'utf8'));
    if(menu){console.log(passed+' recipe discovery and planner checks passed at menus');return;}
    await command('mode:empty');await good(`local rows,total=mc.recipes();assert(total==0 and json.encode(rows)=='[]')`);
    const bad=['null-list','null-entry','bad-grid','bad-length','empty-grid','null-shapeless','null-ingredient','dense-ingredients','zero-output','bad-id','bad-name','dense','text-budget','broken','player-change','world-change','manager-change','list-change','entry-change','registry-change'];
    if(forge)bad.push('bad-option','dense-options','option-budget');
    for(const mode of bad){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.recipes,nil,128);assert(not ok and type(err)=='string',${JSON.stringify(mode)});assert(type(mc.fps())=='number')`);
        await command('mode:');await good(`local r,total=mc.recipes();assert(total==${total} and r[1].output.count==4)`);
    }
    if(forge){await command('mode:empty-ore');await good(`local r=mc.recipes()[1];assert(r.supported and json.encode(r.ingredients[1].options)=='[]');assert(minecraft.recipe_capacity(r,{}).crafts==0)`);}
    const craft=fs.readFileSync(path.resolve(__dirname,'../../../examples/craft-sticks.lua'),'utf8');
    for(const mode of ['craft-full','craft-cursor','craft-occupied','craft-missing']){
        await command('mode:'+mode);await good(craft);assert.equal(await command('audit'),'0 0',mode);
    }
    await command('mode:craft');await good(craft);assert.equal(await command('audit'),'7 4');
    await good(`local c=mc.container();local slots={};for _,s in ipairs(c.slots)do slots[s.slot]=s end;assert(slots[9].item.registry_name=='minecraft:planks' and slots[9].item.damage==2 and slots[9].item.count==6);assert(slots[10].item.registry_name=='minecraft:stick' and slots[10].item.count==4);assert(slots[0].item==nil and slots[1].item==nil and slots[3].item==nil and mc.cursor_item()==nil)`);
    await command('mode:');const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));await good(`assert(#mc.recipes('minecraft:stick')==1)`);
    console.log(passed+' recipe discovery, allocation, crafting example, limits and recovery checks passed');
}
module.exports={checkRecipes};
