package net.minecraft.unmapped;

public class C_81592558 {
    public static class BlockRegistry extends C_80713356 {
        public Object m_55287479(Object block){
            if(System.getProperty("catfood.fixture.typeMode","").equals("broken"))throw new IllegalStateException("Fixture block registry failed");
            return super.m_55287479(block);
        }
    }
    public static C_80713356 f_83036452=new BlockRegistry();
    private final int id;
    private final String key;
    public C_81592558(int id, String key) {
        String mode=System.getProperty("catfood.fixture.typeMode","");
        this.id=mode.equals("modded")&&id!=0?9000:id; this.key=key;
        if(!mode.equals("unregistered"))f_83036452.fixtureRegister(this,this.id,mode.equals("bad-name")?"invalid\u0000:name":id==0?"minecraft:air":mode.equals("modded")?"catfoodtest:stone":"minecraft:stone");
    }
    public static class Stone extends C_81592558 {
        public Stone() { super(1,"tile.stone"); }
    }
    public static int m_63461719(C_81592558 block) { return block.id; }
    public String m_44446722() {
        if (System.getProperty("catfood.fixture.worldMode", "").equals("bad-name")) return "\uD800";
        return key;
    }
    public int m_14593609(C_15815210 state) {
        if(Boolean.getBoolean("catfood.fixture.blockProperties")&&!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Block metadata read off the client thread");
        if (System.getProperty("catfood.fixture.worldMode", "").equals("bad-meta")) throw new IllegalStateException("Expected metadata failure");
        return state.metadata();
    }
}
