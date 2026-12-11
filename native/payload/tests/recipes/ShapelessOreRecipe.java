package net.minecraftforge.oredict;
import net.minecraft.unmapped.C_30892219;
import net.minecraft.unmapped.C_88708284;
import net.minecraft.unmapped.RecipeFixture;
public class ShapelessOreRecipe implements C_30892219 {
    protected java.util.List<Object> input;private C_88708284 result;
    public ShapelessOreRecipe(java.util.List<Object> cells,C_88708284 result){input=cells;this.result=result;}
    public java.util.List<Object> getInput(){RecipeFixture.client();return input;}
    public C_88708284 m_66362834(){RecipeFixture.client();return result;}
}
