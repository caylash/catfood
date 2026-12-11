package net.minecraft.unmapped;
public class C_70737137 {
    public static C_70737137 instance=new C_70737137();
    public java.util.List<C_30892219> recipes;
    public static C_70737137 m_32081319(){RecipeFixture.client();if(instance.recipes==null&&!RecipeFixture.mode.equals("null-list"))RecipeFixture.seed();return instance;}
    public java.util.List<C_30892219> m_34508213(){RecipeFixture.client();return recipes;}
}
