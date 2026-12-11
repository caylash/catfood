const assert=require('node:assert/strict');
async function checkScreenButtons(runtime,{buttonMode,keyScreen,containerClose,screenMode,stallTasks}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('for _,bad in ipairs({0,1,"true",{}}) do assert(not pcall(mc.screen,bad)) end');
    if(stallTasks){await good('local ok,err=pcall(mc.screen,true);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;}
    if(!keyScreen&&!containerClose&&screenMode!=='shadowed'){await good('assert(mc.screen(true)==nil)');return;}
    await good('assert(mc.screen().buttons==nil and mc.screen(false).buttons==nil)');
    if(buttonMode&&!['empty','dense','shadowed','duplicate-id','empty-label'].includes(buttonMode)){
        await good('local ok,err=pcall(mc.screen,true);assert(not ok and type(err)=="string");assert(type(mc.fps())=="number")');return;
    }
    if(buttonMode==='empty'){await good('local s=mc.screen(true);assert(#s.buttons==0 and json.encode(s.buttons)=="[]")');return;}
    if(buttonMode==='dense'){
        await good('local buttons=mc.screen(true).buttons;assert(#buttons==256);for i,b in ipairs(buttons) do assert(b.id==i-1 and b.label=="Button "..(i-1) and b.enabled and b.visible) end;local sample=json.decode(json.encode({buttons[1],buttons[128],buttons[256]}));assert(sample[1].id==0 and sample[2].id==127 and sample[3].id==255)');return;
    }
    await good(`local s=mc.screen(true);assert(s.width==${screenMode==='zero'?0:427} and s.height==${screenMode==='zero'?0:240} and #s.buttons==3);local b=s.buttons[1];assert(b.id==1 and b.x==20 and b.y==20 and b.width==200 and b.height==20 and b.enabled and b.visible);assert(b.label=="${buttonMode==='empty-label'?'':'Done'}");local disabled=s.buttons[2];assert(disabled.id==${buttonMode==='duplicate-id'?1:2} and disabled.label=="Options 🛠" and disabled.enabled==false and disabled.visible==true);local icon=s.buttons[3];assert(icon.id==-7 and icon.x==-10 and icon.label==nil and icon.visible==false);b.id=100;s.buttons[4]={};assert(mc.screen(true).buttons[1].id==1 and #mc.screen(true).buttons==3);assert(json.decode(json.encode(s)).buttons[3].visible==false)`);
    console.log('Optional GUI button snapshots, Unicode/null labels, state flags, duplicate IDs, mod shadows and copy isolation passed');
}
module.exports={checkScreenButtons};
