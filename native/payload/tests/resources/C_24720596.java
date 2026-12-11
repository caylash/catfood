package net.minecraft.unmapped;
public class C_24720596 {
    private static final java.util.Map<C_22168528,C_24720596> f_45011914=new java.util.HashMap<C_22168528,C_24720596>();
    public final int f_24269289;
    private final String label;
    static {new C_24720596(16,"minecraft:sharpness","enchantment.damage.all");new C_24720596(200,"catfoodtest:magnet","enchantment.magnet");}
    public C_24720596(int id,String key,String label){f_24269289=id;this.label=label;f_45011914.put(new C_22168528(key),this);}
    public String m_27822537(){ResourceFixture.client();return label;}
}
