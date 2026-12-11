package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_88708284 {
    public static class Shadow extends C_88708284 {
        private int f_60602012=-1;
        public Shadow(boolean durable,int damage){super(durable,damage);}
    }
    public int f_60602012 = 32;
    private final boolean durable;
    private final int damage;
    private final C_98888256 fixtureItem;
    public C_98888256 m_23235460(){return fixtureItem;}
    public C_74087615 m_26390291(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("NBT read off the client thread");
        return C_74087615.fixtureCreate(damage);
    }
    public C_88708284() { this(false,7); }
    public C_88708284(boolean durable,int damage) {
        this.durable=durable;this.damage=damage;
        fixtureItem=System.getProperty("catfood.fixture.itemMode","").equals("modded")?new C_98888256.ModItem(durable):new C_98888256(durable);
        if(durable)f_60602012=1;
    }
    public int m_02549920() { return durable?1:64; }
    public int m_74550539() {
        if(System.getProperty("catfood.fixture.cursorMode","").equals("bad-durability"))return -1;
        if(Boolean.getBoolean("catfood.fixture.brokenDurability")) throw new IllegalStateException("Expected durability failure");
        return durable?250:0;
    }
    public boolean m_47232453() { return durable; }
    public String m_33380262() {
        if(System.getProperty("catfood.fixture.cursorMode","").equals("bad-name"))return "\uD800";
        if(System.getProperty("catfood.fixture.containerMode","").equals("bad-name"))return "\uD800";
        if (Boolean.getBoolean("catfood.fixture.brokenItem")) throw new IllegalStateException("fixture failure");
        String mode = System.getProperty("catfood.fixture.nameMode", "");
        if (mode.equals("invalid")) return "\uD800";
        if (mode.equals("empty")) return "";
        if (mode.equals("huge")) { char[] text = new char[9 * 1024 * 1024]; java.util.Arrays.fill(text, 'x'); return new String(text); }
        if (mode.equals("long")) {
            char[] prefix = new char[127], suffix = new char[128];
            java.util.Arrays.fill(prefix, 'a'); java.util.Arrays.fill(suffix, 'b');
            return new String(prefix) + "\uD83D\uDC08" + new String(suffix) + "\u0000\uD83D\uDC08";
        }
        return "Test \uD83D\uDC08";
    }
    public int m_30227787() {
        if(Boolean.getBoolean("catfood.fixture.snapshotChecks")){
            if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Inventory metadata read off the client thread");
            return Minecraft.fixtureInventoryRevision;
        }
        return damage;
    }
}
