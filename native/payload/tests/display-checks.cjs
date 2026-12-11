const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
async function checkDisplay(runtime,command,{menu=false,missingGame=false,stallTasks=false}={}){
    let passed=0;
    const good=async source=>{const run=await runtime.execute(source);assert(run.ok,run.output+'\nSource: '+source);passed++;};
    if(missingGame||stallTasks){
        await good(`local ok,err=pcall(mc.settings);assert(not ok and type(err)=='string');ok,err=pcall(mc.translate,'menu.singleplayer');assert(not ok and type(err)=='string');assert(minecraft.strip_formatting(utf8.char(167)..'aHello')=='Hello')`);
        console.log('Display queries fail safely '+(missingGame?'without Minecraft':'when client tasks stall'));return;
    }
    await good(`assert(catfood.api_version==78 and catfood.has('mc.settings') and catfood.has('mc.translate') and type(minecraft.strip_formatting)=='function');local s=assert(mc.settings());assert(s.fov==70 and s.gamma==.5 and s.gui_scale==0 and s.language=='en_US' and not s.force_unicode_font and not s.hide_gui and s.perspective==0);assert(mc.translate('menu.singleplayer')=='Singleplayer')`);
    if(menu)await good(`assert(not mc.in_world());assert(mc.settings() and mc.translate('unicode')==utf8.char(29483)..' '..utf8.char(128008))`);
    await good(`local s=mc.settings();s.fov=1;s.language='changed';assert(mc.settings().fov==70 and mc.settings().language=='en_US');assert(mc.translate('same.key')=='same.key' and mc.translate('empty')=='' and mc.translate('missing.key')==nil and mc.translate('')==nil)`);
    await good(`local label=mc.translate('modded.greeting',utf8.char(29483)..' '..utf8.char(128008),12,2.5,true);assert(label==utf8.char(167)..'aHello '..utf8.char(29483)..' '..utf8.char(128008)..': 12 / 2.5 / true');assert(minecraft.strip_formatting(label):sub(1,5)=='Hello');assert(mc.translate('percent')=='100%');assert(mc.translate('numeric',7,1.25)=='0007 / 1.25');assert(mc.translate('error','oops')=='Format error: %d')`);
    await good(`assert(mc.translate('modded.greeting',string.rep('a',1024),'','',''));assert(mc.translate('same.key',string.rep(utf8.char(128008),512))=='same.key')`);
    for(const expression of [
        `mc.translate()`,`mc.translate(1)`,`mc.translate(false)`,`mc.translate({})`,
        `mc.translate(string.rep('x',257))`,`mc.translate('a'..string.char(0))`,`mc.translate('a'..string.char(10))`,`mc.translate(string.char(255))`,
        `mc.translate('same.key',nil)`,`mc.translate('same.key',{})`,`mc.translate('same.key',function()end)`,
        `mc.translate('same.key',0/0)`,`mc.translate('same.key',math.huge)`,
        `mc.translate('same.key',string.rep('x',1025))`,`mc.translate('same.key',string.char(0))`,`mc.translate('same.key',string.char(255))`,
        `mc.translate('same.key',unpack({1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17}))`
    ])await good(`assert(not pcall(function()${expression} end))`);
    await command('mode:updated');await good(`local s=mc.settings();assert(s.fov==95 and s.gamma==8 and s.gui_scale==3 and s.language=='ja_JP' and s.force_unicode_font and s.hide_gui and s.perspective==2);assert(mc.translate('menu.singleplayer')==utf8.char(12471,12531,12464,12523,12503,12524,12452))`);
    await command('mode:no-settings');await good(`assert(mc.settings()==nil and mc.translate('menu.singleplayer')=='Singleplayer')`);
    await command('mode:no-locale');await good(`assert(mc.translate('menu.singleplayer')==nil and mc.settings().fov==70)`);
    for(const mode of ['nan','infinity','negative-scale','bad-perspective','null-language','bad-language','long-language']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.settings);assert(not ok and type(err)=='string')`);
        await command('mode:');await good(`assert(mc.settings().fov==70)`);
    }
    for(const mode of ['no-map','bad-value','bad-unicode','nul','long-template','huge-width','huge-precision','huge-index','many-placeholders','bad-placeholder','long-result','locale-change','map-change','template-change']){
        await command('mode:'+mode);await good(`local ok,err=pcall(mc.translate,'menu.singleplayer','value');assert(not ok and type(err)=='string')`);
        await command('mode:');await good(`assert(mc.translate('menu.singleplayer')=='Singleplayer')`);
    }
    await good(fs.readFileSync(path.resolve(__dirname,'../../../examples/display-language.lua'),'utf8'));
    const reload=await runtime.reload();assert(reload.ok&&reload.runtime.apiVersion===78,JSON.stringify(reload));
    await good(`assert(mc.settings().language=='en_US' and mc.translate('menu.singleplayer')=='Singleplayer')`);
    console.log(passed+' display/settings/localization checks passed'+(menu?' at menus':''));
}
module.exports={checkDisplay};
