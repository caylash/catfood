const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
async function checkDrawing(runtime,{menu=false}={}){
    const good=async source=>{const r=await runtime.execute(source);assert(r.ok,r.output);};
    await good('assert(not pcall(mc.draw,{})); mc.clear_draw()');
    const run=await runtime.start({documentId:'drawing-check',source:`
        for _,commands in ipairs({false,{bad=true},{[2]={}},{{type="wat",x=0,y=0}},{{type="box",x=0,y=0,x2=0,y2=1}},{{type="line",x=0/0,y=1,x2=2,y2=3}},{{type="text",x=0,y=0,text=string.char(255)}},{{type="text",x=0,y=0,text=string.rep("a",257)}},{{type="text",x=0,y=0,text="line\\nbreak"}},{{type="box",x=0,y=0,x2=1,y2=1,color="#bad"}},{{type="line",x=0,y=0,x2=1,y2=1,width=0}}}) do assert(not pcall(mc.draw,commands)) end
        for _,align in ipairs({"centre","",false,0,{},string.char(0)}) do assert(not pcall(mc.draw,{{type="text",x=50,y=20,text="label",align=align}})) end
        for _,align in ipairs({"left","center","right"}) do assert(mc.draw({{type="text",x=50,y=20,text="label",align=align}})==1) end
        local huge={}; for i=1,129 do huge[i]={type="text",x=0,y=0,text="x"} end; assert(not pcall(mc.draw,huge))
        local frame={{type="text",x=20,y=20,text="Catfood 🐈",color="#ffFFFF"},{type="box",x=20,y=40,x2=150,y2=55,filled=true},{type="line",x=-5,y=60,x2=200,y2=60,width=2}}
        for i=1,8 do assert(mc.draw(frame)==3); mc.clear_draw() end
        assert(mc.draw(frame)==3); assert(mc.draw({})==0); assert(mc.draw(frame)==3)
        catfood.every(0.1,function() mc.draw(frame) end); print("draw ready")
    `});
    assert(run.running&&run.output==='draw ready\n',JSON.stringify(run));
    await runtime.stop('drawing-check');
    const deadline=Date.now()+3000;let stopped=false;
    while(Date.now()<deadline){const events=await runtime.poll();if(events.some(e=>e.id===run.id&&e.state==='stopped')){stopped=true;break;}await new Promise(r=>setTimeout(r,20));}
    assert(stopped,'Drawing script did not stop');
    const bytes=extension=>{const data=fs.readFileSync(path.join(__dirname,'fixtures/drawing-test.'+extension));const chunks=[];for(let i=0;i<data.length;i+=64)chunks.push('string.char('+[...data.subarray(i,i+64)].join(',')+')');return chunks.join('..');};
    const rich=await runtime.start({documentId:'drawing-rich',source:`
        local width,height=mc.measure_text('Catfood',16);local large,tall=mc.measure_text('Catfood',32);assert(width>0 and large>width and tall>height)
        assert(mc.truncate_text('Catfood',width,16)=='Catfood');assert(mc.measure_text(mc.truncate_text('Catfood drawing',width,16),16)<=width)
        assert(mc.truncate_text('long',0,16)=='');local lines=mc.wrap_text('hello\\nworld',200,16);assert(#lines==2 and lines[1]=='hello' and lines[2]=='world')
        local wrapped=mc.wrap_text('Unicode 猫 drawing',60,16);for _,line in ipairs(wrapped) do assert(utf8.len(line) and mc.measure_text(line,16)<=60) end
        assert(not pcall(mc.measure_text,string.char(255)));assert(not pcall(mc.measure_text,'a',7));assert(not pcall(mc.wrap_text,'a',0/0))
        for _,data in ipairs({${bytes('png')},${bytes('jpg')},${bytes('bmp')}}) do local image,err=mc.load_image(data);assert(image,err);assert(image.width==2 and image.height==2);assert(not pcall(function() image.width=5 end));image:close();image:close() end
        local invalid,why=mc.load_image('not an image');assert(invalid==nil and why)
        local raw=${bytes('png')};local images={};for i=1,8 do images[i]=assert(mc.load_image(raw)) end;assert(not mc.load_image(raw))
        assert(mc.draw({{type='image',x=0,y=0,x2=20,y2=20,image=images[1],opacity=.5}})==1)
        for _,image in ipairs(images) do image:close() end
        local retained={};for i=1,7 do retained[i]=assert(mc.load_image(raw)) end;assert(not mc.load_image(raw));mc.clear_draw();retained[8]=assert(mc.load_image(raw));for _,image in ipairs(retained) do image:close() end
        assert(not pcall(mc.draw,{{type='image',x=0,y=0,x2=10,y2=10,image=images[1]}}))
        for _,command in ipairs({{type='circle',x=1,y=1,radius=0},{type='box',x=0,y=0,x2=5,y2=5,opacity=2},{type='rounded_rect',x=0,y=0,x2=10,y2=10,radius=7},{type='progress',x=0,y=0,x2=10,y2=10,value=0/0},{type='polygon',points={{x=0,y=0}}},{type='arc',x=0,y=0,radius=5,sweep=400}}) do assert(not pcall(mc.draw,{command})) end
        local image=assert(mc.load_image(raw));local frame={
            {type='circle',x=40,y=40,radius=20,filled=true,opacity=.5},
            {type='rounded_rect',x=70,y=20,x2=160,y2=60,radius=8,filled=true},
            {type='progress',x=20,y=80,x2=220,y2=100,value=.6,background='#222222'},
            {type='polygon',points={{x=20,y=120},{x=80,y=120},{x=50,y=150}},filled=true},
            {type='arc',x=120,y=140,radius=20,start=0,sweep=270},
            {type='image',x=170,y=120,x2=210,y2=160,image=image,opacity=.75},
            {type='text',x=20,y=180,text='Catfood 猫',size=24,opacity=.8}
        };assert(mc.draw(frame)==7);catfood.every(.05,function() mc.draw(frame) end);print('richer drawing passed')
    `});
    assert(rich.ok&&rich.running&&rich.output.includes('richer drawing passed'),JSON.stringify(rich));
    await runtime.stop('drawing-rich');let richStopped=false;for(let i=0;i<100&&!richStopped;i++){const events=await runtime.poll();richStopped=events.some(e=>e.id===rich.id&&e.state==='stopped');await new Promise(resolve=>setTimeout(resolve,10));}assert(richStopped,'Image-owning drawing run did not stop');
    const pending=await runtime.start({documentId:'drawing-reload',source:`local image=assert(mc.load_image(${bytes('png')}));local frame={{type='image',x=0,y=0,x2=20,y2=20,image=image}};mc.draw(frame);catfood.every(.05,function() mc.draw(frame) end)`});
    assert(pending.ok&&pending.running,JSON.stringify(pending));const reload=await runtime.reload();assert(reload.ok,JSON.stringify(reload));
    const fresh=await runtime.start({documentId:'drawing-fresh',source:`local image=assert(mc.load_image(${bytes('png')}));assert(image.width==2);image:close();print('fresh')`});assert(fresh.ok&&!fresh.running,JSON.stringify(fresh));
    await good('assert(mc.health()=='+(menu?'nil':'18.5')+')');
    console.log('Drawing validation, Unicode labels, frame replacement, repeated creation/clear and managed Stop passed');
}
module.exports={checkDrawing};
