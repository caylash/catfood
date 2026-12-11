const assert = require('node:assert/strict');

async function checkUtf8(runtime) {
    const good = async source => {
        const result = await runtime.execute(source);
        assert(result.ok, result.output);
    };
    const quote = bytes => '"'+[...Buffer.from(bytes)].map(byte=>'\\'+String(byte).padStart(3,'0')).join('')+'"';
    const vectors = [[], [0], [65,233,0x4e2d,0x1f408], [0x7f,0x80,0x7ff,0x800,0xd7ff,0xe000,0xffff,0x10000,0x10ffff]];
    let seed = 12345;
    const random = [];
    for (let i=0;i<20;i++) { seed=(Math.imul(seed,1664525)+1013904223)>>>0;let value=seed%0x110000;if(value>=0xd800&&value<=0xdfff)value=0xe000;random.push(value); }
    vectors.push(random);
    for (const points of vectors) {
        const text=String.fromCodePoint(...points),positions=[];
        let cursor=1;
        for(const point of points){positions.push(cursor);cursor+=Buffer.byteLength(String.fromCodePoint(point));}
        await good(`local expected={${points.join(',')}}; local positions={${positions.join(',')}}; local text=${quote(text)}
assert(utf8.char(unpack(expected))==text); assert(utf8.len(text)==#expected)
local values={utf8.codepoint(text,1,-1)}; assert(#values==#expected)
local count=0
for position,value in utf8.codes(text) do count=count+1; assert(position==positions[count] and value==expected[count]) end
assert(count==#expected)
local parts={}; for value in text:gmatch(utf8.charpattern) do parts[#parts+1]=value end
assert(#parts==#expected and table.concat(parts)==text)
for i,value in ipairs(expected) do
 assert(values[i]==value and utf8.offset(text,i)==positions[i]); assert(utf8.offset(text,-i)==positions[#expected-i+1])
 local finish=positions[i+1] and positions[i+1]-1 or #text
 for byte=positions[i],finish do assert(utf8.offset(text,0,byte)==positions[i]) end
end
assert(utf8.offset(text,#expected+1)==#text+1); assert(utf8.offset(text,#expected+2)==nil); assert(utf8.offset(text,-#expected-1)==nil)`);
    }
    for(const bytes of [[128],[192,175],[224,128,128],[237,160,128],[244,144,128,128],[245,128,128,128],[240,159],[194,65]]){
        await good(`local bad=${quote(bytes)}; local count,pos=utf8.len(bad); assert(count==nil and pos==1)
local count2,pos2=utf8.len("a"..bad); assert(count2==nil and pos2==2)
assert(not pcall(utf8.codepoint,bad)); assert(not pcall(function() for p,c in utf8.codes(bad) do end end))`);
    }
    await good('local text="a🐈b"; assert(utf8.len(text,2,2)==1); assert(utf8.len(text,-1)==1); local n,p=utf8.len(text,3); assert(n==nil and p==3); assert(utf8.codepoint(text,2)==0x1f408); assert(utf8.codepoint(text,-1)==98); assert(utf8.offset(text,2,2)==6); assert(utf8.offset(text,-1,6)==2); assert(not pcall(utf8.offset,text,1,3))');
    for (const source of [
        'utf8.char(-1)','utf8.char(0x110000)','utf8.char(0xd800)','utf8.char(0xdfff)','utf8.char(0/0)','utf8.char(math.huge)','utf8.char(1.5)','utf8.char(nil,65)',
        'utf8.len(false)','utf8.len("a",0)','utf8.len("a",3)','utf8.len("a",1,2)','utf8.len("a",1.5)',
        'utf8.codepoint("a",0)','utf8.codepoint("a",1,2)','utf8.codes({})','utf8.offset("a")','utf8.offset("a",1,0)','utf8.offset("a",0,3)','utf8.offset("a",math.huge)'
    ]) await good('assert(not pcall(function() '+source+' end))');
    console.log('UTF-8 scalar, byte-index, iterator, offset, invalid-input, and pattern checks passed');
}

module.exports = { checkUtf8 };
