package net.minecraft.unmapped;
public class C_55756098 implements C_30892219 {
    public int f_28520497,f_39868388;public C_88708284[] f_56782558;public boolean f_97412240;
    public C_88708284 result;
    public C_55756098(int width,int height,C_88708284[] cells,C_88708284 result){f_28520497=width;f_39868388=height;f_56782558=cells;this.result=result;}
    public C_88708284 m_66362834(){RecipeFixture.client();RecipeFixture.change();return result;}
    public static class Custom extends C_55756098 {public Custom(C_88708284 result){super(1,1,new C_88708284[]{result},result);}}
}
