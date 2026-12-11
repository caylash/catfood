package net.minecraft.unmapped;
public class C_26934808 {
    private static final java.util.Map<C_22168528,C_26934808> f_82050280=new java.util.HashMap<C_22168528,C_26934808>();
    public final int f_00979005;
    private final String label;
    static {new C_26934808(1,"minecraft:speed","potion.moveSpeed");new C_26934808(100,"catfoodtest:haste","potion.modded");}
    public C_26934808(int id,String key,String label){this.f_00979005=id;this.label=label;f_82050280.put(new C_22168528(key),this);}
    public String m_14916878(){ResourceFixture.client();return label;}
}
