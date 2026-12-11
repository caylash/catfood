package net.minecraftforge.oredict;
import net.minecraft.unmapped.C_30892219;
import net.minecraft.unmapped.C_88708284;
import net.minecraft.unmapped.RecipeFixture;
public class ShapedOreRecipe implements C_30892219 {
    protected int width,height;protected boolean mirrored;protected Object[] input;private C_88708284 result;
    public ShapedOreRecipe(int w,int h,Object[] cells,C_88708284 result,boolean mirror){width=w;height=h;input=cells;this.result=result;mirrored=mirror;}
    public Object[] getInput(){RecipeFixture.client();return input;}
    public C_88708284 m_66362834(){RecipeFixture.client();return result;}
}
