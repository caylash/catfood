-- Execute the actual example with controlled key events and profile state.
local keys,profiles,timers={}, {default={},compact={}}, {}
local active,saves,frames,cleared="default",0,{},0
local function connection(callback) local c={active=true,callback=callback};function c:disconnect() self.active=false end;return c end
local env=setmetatable({print=function() end},{__index=_G})
env.config={load=function() return true end,currentProfile=function() return active end,
    get=function(key,default) local value=profiles[active][key];if value==nil then return default end;return value end,
    set=function(key,value) profiles[active][key]=value;return true end,
    save=function() saves=saves+1;return true end,useProfile=function(name) active=name;return true end}
env.catfood={api_version=59,on_key=function(key,callback) keys[key]=connection(callback);return keys[key] end,
    every=function(_,callback) local c=connection(callback);timers[#timers+1]=c;return c end}
env.mc={window_focused=function() return true end,player=function() return {health=12,max_health=20} end,
    truncate_text=function(text) return text end,draw=function(frame) frames[#frames+1]=frame end,
    clear_draw=function() cleared=cleared+1 end}
local script=assert(loadfile("examples/persistent-hud.lua"));setfenv(script,env);script()
assert(#frames==1 and frames[1][5].value==.6 and frames[1][2].color=="#55CCFF")
keys.F7.callback();assert(saves==1 and profiles.default.opacity>.9)
keys.F6.callback();assert(active=="compact" and frames[#frames][3].size==14)
keys.F7.callback();assert(saves==2 and profiles.compact.opacity>.9)
keys.F6.callback();assert(active=="default" and frames[#frames][1].opacity==profiles.default.opacity)
keys.F9.callback();assert(cleared==1 and not timers[1].active)
for _,value in pairs(keys) do assert(not value.active,"F9 left a key subscription active") end
print("Persistent HUD profile switches, saved opacity and F9 cleanup passed")
