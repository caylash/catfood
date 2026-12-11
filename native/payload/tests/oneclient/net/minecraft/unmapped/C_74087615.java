package net.minecraft.unmapped;
public class C_74087615 extends C_97075175 {
    public final java.util.Map<String,C_97075175> fixtureTags=new java.util.LinkedHashMap<>();
    public C_74087615(){super(10);}
    public void fixtureCopy(C_74087615 extra){fixtureId=extra.fixtureId;fixtureTags.putAll(extra.fixtureTags);}
    public java.util.Set<String> m_02596842(){return fixtureTags.keySet();}
    public C_97075175 m_66736330(String key){
        if(System.getProperty("catfood.fixture.nbtMode","").equals("huge-keys"))throw new IllegalStateException("Oversized keys must be rejected before reading child tags");
        return fixtureTags.get(key);
    }
    public static C_74087615 fixtureCreate(int damage){
        String mode=System.getProperty("catfood.fixture.nbtMode","");
        if(mode.isEmpty())return null;
        if(mode.equals("broken"))throw new IllegalStateException("Fixture NBT read failed");
        C_74087615 root=new C_74087615();
        if(mode.equals("empty"))return root;
        if(mode.equals("bad-root")){root.fixtureId=9;return root;}
        if(mode.equals("cycle")){root.fixtureTags.put("self",root);return root;}
        if(mode.equals("depth")){
            C_74087615 next=root;
            for(int i=0;i<18;i++){C_74087615 child=new C_74087615();next.fixtureTags.put("child",child);next=child;}
            return root;
        }
        if(mode.equals("huge-array")){root.fixtureTags.put("bytes",new C_97075175.Bytes(new byte[4096]));return root;}
        if(mode.equals("huge-list")){
            C_79370641 list=new C_79370641();for(int i=0;i<4096;i++)list.fixtureTags.add(new C_97075175(0));root.fixtureTags.put("list",list);return root;
        }
        if(mode.equals("huge-compound")){for(int i=0;i<4096;i++)root.fixtureTags.put("key"+i,new C_97075175(0));return root;}
        if(mode.equals("huge-keys")){
            char[] chars=new char[16370];java.util.Arrays.fill(chars,'x');String prefix=new String(chars);
            for(int i=0;i<17;i++)root.fixtureTags.put(prefix+i,new C_97075175(0));return root;
        }
        if(mode.equals("huge-string")||mode.equals("large-text")){
            char[] chars=new char[mode.equals("huge-string")?16385:16384];java.util.Arrays.fill(chars,'a');
            for(int i=0;i<(mode.equals("large-text")?20:1);i++)root.fixtureTags.put("key"+i,new C_97075175.Text(new String(chars)));return root;
        }
        if(mode.equals("bad-unicode")){root.fixtureTags.put("text",new C_97075175.Text("\uD800"));return root;}
        if(mode.equals("missing")){root.fixtureTags.put("missing",null);return root;}
        if(mode.equals("unknown")){root.fixtureTags.put("future",new C_97075175(12));return root;}
        root.fixtureTags.put("byte",new C_97075175.Numeric(1,-128,0));
        root.fixtureTags.put("short",new C_97075175.Numeric(2,32767,0));
        root.fixtureTags.put("int",new C_97075175.Numeric(3,Integer.MIN_VALUE,0));
        root.fixtureTags.put("long",new C_97075175.Numeric(4,Long.MAX_VALUE,0));
        root.fixtureTags.put("negative_long",new C_97075175.Numeric(4,Long.MIN_VALUE,0));
        root.fixtureTags.put("float",new C_97075175.Numeric(5,0,1.25));
        root.fixtureTags.put("double",new C_97075175.Numeric(6,0,-2.5));
        root.fixtureTags.put("nan",new C_97075175.Numeric(6,0,Double.NaN));
        root.fixtureTags.put("infinity",new C_97075175.Numeric(5,0,Double.POSITIVE_INFINITY));
        root.fixtureTags.put("bytes",new C_97075175.Bytes(new byte[]{-128,0,127}));
        root.fixtureTags.put("ints",new C_97075175.Ints(new int[]{Integer.MIN_VALUE,0,Integer.MAX_VALUE}));
        root.fixtureTags.put("stack_damage",new C_97075175.Numeric(3,damage,0));
        root.fixtureTags.put("text",new C_97075175.Text("Mod \uD83D\uDC08 \"quoted\"\\\n\u0000"));
        root.fixtureTags.put("empty_list",new C_79370641());root.fixtureTags.put("empty_compound",new C_74087615());
        root.fixtureTags.put("empty_bytes",new C_97075175.Bytes(new byte[0]));root.fixtureTags.put("empty_ints",new C_97075175.Ints(new int[0]));
        root.fixtureTags.put("end",new C_97075175(0));
        C_79370641 ench=new C_79370641();C_74087615 enchant=new C_74087615();
        enchant.fixtureTags.put("id",new C_97075175.Numeric(2,16,0));enchant.fixtureTags.put("lvl",new C_97075175.Numeric(2,5,0));ench.fixtureTags.add(enchant);
        root.fixtureTags.put("ench",ench);return root;
    }
}
