package net.minecraft.unmapped;

public class C_28105876 {
    public int f_37435859=Boolean.getBoolean("catfood.fixture.zeroState")?0:1;
    public String f_53376351=System.getProperty("catfood.fixture.environmentMode","").equals("bad-name")?"\uD800":"Plains \uD83C\uDF3F";
    public float f_44238893=Boolean.getBoolean("catfood.fixture.zeroState")?0:.8f;
    public float f_68819846=Boolean.getBoolean("catfood.fixture.zeroState")?0:.4f;
    public static class Shadow extends C_28105876 {
        public int f_37435859=999;
        public String f_53376351="Shadow fields";
        public float f_44238893=999,f_68819846=999;
    }
    public C_28105876() {
        if(System.getProperty("catfood.fixture.environmentMode","").equals("modded")){f_37435859=5000;f_53376351="Modded \uD83E\uDDEA";f_44238893=2;f_68819846=.25f;}
        if(System.getProperty("catfood.fixture.environmentMode","").equals("non-finite"))f_44238893=Float.NaN;
    }
}
