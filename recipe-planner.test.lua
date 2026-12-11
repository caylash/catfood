if not minecraft then mc={};dofile('native/payload/bootstrap.lua')end
local passed=0
local function check(value)assert(value);passed=passed+1 end
local function option(name,damage)return {registry_name=name,damage=damage or 0,wildcard=damage==32767}end
local function recipe(choices)
    local ingredients={}
    for i,options in ipairs(choices)do ingredients[i]={slot=i,count=1,options=options}end
    return {kind='shapeless',supported=true,output={count=4},ingredients=ingredients}
end
local function item(slot,name,count,damage)return {slot=slot,registry_name=name,count=count,damage=damage or 0}end
local a,b=option('test:a'),option('test:b')
local r=recipe({{a,b},{a}})
local items={item(0,'test:a',1),item(1,'test:b',1)}
local p=minecraft.recipe_plan(r,4,items)
check(p.craftable and p.crafts==1 and p.produced==4 and p.extra==0 and #p.missing==0)
check(#p.allocations==2 and p.allocations[1].ingredient==2 and p.allocations[1].slot==0 and p.allocations[2].ingredient==1)
check(minecraft.recipe_capacity(r,items).crafts==1)
check(items[1].count==1 and r.ingredients[1].options[1].registry_name=='test:a')
p=minecraft.recipe_plan(r,8,{item(0,'test:a',3),item(1,'test:b',1)})
check(p.craftable and p.crafts==2 and #p.allocations==3)
p=minecraft.recipe_plan(r,8,items)
check(not p.craftable and #p.missing>0 and p.required[1].count==2)
check(minecraft.recipe_capacity(r,{item(0,'test:a',100)}).crafts==50)
check(minecraft.recipe_capacity(r,{}).produced==0)
p=minecraft.recipe_plan(r,1,items);check(p.crafts==1 and p.extra==3)
p=minecraft.recipe_plan(r,0,{});check(p.craftable and p.produced==0 and #p.allocations==0 and json.encode(p.missing)=='[]')
p=minecraft.recipe_plan(r,4);check(not p.craftable and #p.missing==2)
local wildcard=recipe({{option('test:a',32767)},{option('test:a',1)}})
p=minecraft.recipe_plan(wildcard,4,{item(2,'test:a',1,1),item(3,'test:a',1,2)})
check(p.craftable and p.allocations[1].ingredient==2 and p.allocations[2].ingredient==1)
check(not minecraft.recipe_plan(wildcard,4,{item(0,'test:a',5,2)}).craftable)
check(not minecraft.recipe_plan(r,4,{item(0,'test:a',20,1)}).craftable)
check(minecraft.recipe_capacity(recipe({{}}),items).crafts==0)
local shaped=recipe({{a},{a}});shaped.kind='shaped';shaped.width=1;shaped.height=2
check(minecraft.recipe_plan(shaped,4,{item(9,'test:a',2)}).craftable)
check(minecraft.recipe_capacity(shaped,{item(9,'test:a',2147483647)}).crafts==1073741823)
local function rejects(fn)check(not pcall(fn))end
rejects(function()minecraft.recipe_plan({supported=false},4,items)end)
rejects(function()minecraft.recipe_plan(r,-1,items)end)
rejects(function()minecraft.recipe_plan(r,0/0,items)end)
rejects(function()minecraft.recipe_plan(r,4,{items[1],items[1]})end)
rejects(function()minecraft.recipe_plan(r,4,{item(-1,'test:a',1)})end)
rejects(function()minecraft.recipe_plan(r,4,{item(0,'test:a',-1)})end)
rejects(function()minecraft.recipe_plan(r,4,{item(0,'test:a',1.5)})end)
rejects(function()minecraft.recipe_plan(r,4,{item(0,'invalid',1)})end)
rejects(function()minecraft.recipe_plan(r,4,{item(0,'test:a'..string.char(0),1)})end)
rejects(function()minecraft.recipe_plan(r,4,{[2]=items[1]})end)
rejects(function()local x=recipe({{a}});x.ingredients[1].options[1]={registry_name='test:a',damage=0,wildcard=true};minecraft.recipe_plan(x,4,items)end)
rejects(function()local x=recipe({{a},{a}});x.ingredients[2].slot=1;minecraft.recipe_plan(x,4,items)end)
rejects(function()local x=recipe({{a}});x.ingredients[1].count=2;minecraft.recipe_plan(x,4,items)end)
rejects(function()local x=recipe({{a}});x.kind='shaped';x.width=4;x.height=1;minecraft.recipe_plan(x,4,items)end)
rejects(function()local x=recipe({{a}});x.ingredients[1].options={};for i=1,257 do x.ingredients[1].options[i]=a end;minecraft.recipe_plan(x,4,items)end)
rejects(function()local x={};for i=1,129 do x[i]=item(i,'test:a',1)end;minecraft.recipe_plan(r,4,x)end)
local old={output_count=4,ingredients={wood=2}}
check(minecraft.recipe_plan(old,5,{wood=3}).missing.wood==1)
check(minecraft.recipe_capacity(old,{wood=10}).produced==20)
-- Compare the flow allocator with exhaustive assignments on small independent cases.
local seed=17
local function random(n)seed=seed*48271%2147483647;return seed%n end
for case=1,100 do
    local choices,stock={},{}
    for i=1,3 do stock[i]=random(3)end
    for i=1,2+random(2)do
        choices[i]={}
        for j=1,3 do if random(2)==1 then choices[i][#choices[i]+1]=option('test:'..j)end end
    end
    local sample=recipe(choices);sample.output.count=1
    local supplied={};for i=1,3 do supplied[i]=item(i,'test:'..i,stock[i])end
    local function possible(crafts)
        local left={stock[1],stock[2],stock[3]}
        local function assign(step)
            if step>#choices*crafts then return true end
            local need=choices[(step-1)%#choices+1]
            for _,choice in ipairs(need)do
                local index=tonumber(choice.registry_name:sub(6))
                if left[index]>0 then left[index]=left[index]-1;if assign(step+1)then return true end;left[index]=left[index]+1 end
            end
            return false
        end
        return assign(1)
    end
    local capacity=0;while possible(capacity+1)do capacity=capacity+1 end
    check(minecraft.recipe_capacity(sample,supplied).crafts==capacity)
    check(minecraft.recipe_plan(sample,capacity+1,supplied).craftable==false)
end
print(passed..' recipe allocation, alternatives, metadata, bounds and legacy checks passed')
