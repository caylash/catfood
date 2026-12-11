package catfood.runtime.v49;

import catfood.runtime.v25.ItemData;
import catfood.runtime.v25.ItemIdentity;
import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.Callable;

/** Copies registered crafting descriptions; never invokes matches or performs crafting. */
public final class RecipeQuery implements Callable<Object[]> {
    private final Object client;
    private final String filter;
    private final int limit,offset;
    private int units,options;
    public RecipeQuery(Object client,String filter,int limit,int offset){this.client=client;this.filter=filter;this.limit=limit;this.offset=offset;}
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Class<?> optionalType(ClassLoader loader,String name)throws Exception {try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){return null;}}
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private String text(Object value,int maximum,boolean account){
        if(!(value instanceof String))throw new IllegalStateException("Invalid recipe text");String s=(String)value;
        if(s.length()>maximum||account&&(units+=s.length())>262144)throw new IllegalStateException("Recipe text limit exceeded");
        for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c==0)throw new IllegalStateException("Invalid recipe text");if(Character.isHighSurrogate(c)){if(++i==s.length()||!Character.isLowSurrogate(s.charAt(i)))throw new IllegalStateException("Invalid recipe Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid recipe Unicode");}
        return s;
    }
    private static Class<?> managerType,recipeType,shaped,shapeless,stack,oreShaped,oreShapeless;
    private static Method instance,list,output,damage,oreGrid,oreList;
    private static Field width,height,grid,loose,copyNbt,oreWidth,oreHeight,oreMirror,playerField,worldField,registryField;
    private static boolean prepared;
    private static synchronized void prepare(ClassLoader loader)throws Exception {
        if(prepared)return;
        managerType=type(loader,"net.minecraft.item.crafting.CraftingManager","abt","net.minecraft.unmapped.C_70737137");
        recipeType=type(loader,"net.minecraft.item.crafting.IRecipe","abs","net.minecraft.unmapped.C_30892219");
        shaped=type(loader,"net.minecraft.item.crafting.ShapedRecipes","abv","net.minecraft.unmapped.C_55756098");shapeless=type(loader,"net.minecraft.item.crafting.ShapelessRecipes","abw","net.minecraft.unmapped.C_84171032");
        stack=type(loader,"net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284");
        instance=method(managerType,"getInstance","a","m_32081319");list=method(managerType,"getRecipeList","b","m_34508213");output=method(recipeType,"getRecipeOutput","b","m_66362834");damage=method(stack,"getItemDamage","h","m_30227787");
        width=field(shaped,"recipeWidth","a","f_28520497");height=field(shaped,"recipeHeight","b","f_39868388");grid=field(shaped,"recipeItems","c","f_56782558");copyNbt=field(shaped,"copyIngredientNBT","e","f_97412240");loose=field(shapeless,"recipeItems","b","f_53450098");
        oreShaped=optionalType(loader,"net.minecraftforge.oredict.ShapedOreRecipe");oreShapeless=optionalType(loader,"net.minecraftforge.oredict.ShapelessOreRecipe");
        if(oreShaped!=null){oreGrid=method(oreShaped,"getInput");oreWidth=field(oreShaped,"width");oreHeight=field(oreShaped,"height");oreMirror=field(oreShaped,"mirrored");}
        if(oreShapeless!=null)oreList=method(oreShapeless,"getInput");
        playerField=field(type(loader,"net.minecraft.client.Minecraft","ave"),"thePlayer","h","f_28396371");worldField=field(type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"worldObj","o","f_94306729");
        registryField=field(type(loader,"net.minecraft.item.Item","zw","net.minecraft.unmapped.C_98888256"),"itemRegistry","e","f_01608225");
        prepared=true;
    }
    private Object[] option(Object value)throws Exception {
        if(++options>8192||!stack.isInstance(value))throw new IllegalStateException("Invalid recipe ingredient or option limit exceeded");
        Object[] identity=ItemIdentity.read(value);String name=text(identity[1],256,true);int meta=((Number)damage.invoke(value)).intValue();
        return new Object[]{name,identity[0],Integer.valueOf(meta),Boolean.valueOf(meta==32767)};
    }
    private Object[] ingredient(int slot,Object raw)throws Exception {
        ArrayList<Object[]> choices=new ArrayList<Object[]>();
        if(raw instanceof List){List<?> alternatives=(List<?>)raw;if(alternatives.size()>256)throw new IllegalStateException("Recipe alternatives exceed 256");for(Object choice:alternatives){if(choices.size()>=256)throw new IllegalStateException("Recipe alternatives exceed 256");choices.add(option(choice));}}
        else choices.add(option(raw));
        return new Object[]{Integer.valueOf(slot),choices.toArray(new Object[choices.size()][])};
    }
    private Object[] copy(int index,Object recipe,Object result)throws Exception {
        Class<?> type=recipe.getClass();boolean vanillaShape=type==shaped,forgeShape=type==oreShaped,vanillaLoose=type==shapeless,forgeLoose=type==oreShapeless;
        String kind=vanillaShape||forgeShape?"shaped":vanillaLoose||forgeLoose?"shapeless":"custom";
        boolean supported=!kind.equals("custom");String reason=supported?null:"custom_recipe";
        if(vanillaShape&&copyNbt.getBoolean(recipe)){supported=false;reason="dynamic_output";}
        if(result==null){supported=false;reason="dynamic_output";}
        Object[] item=result==null?null:ItemData.read(result);
        if(item!=null){text(item[0],4096,true);text(((Object[])item[2])[1],256,true);if(((int[])item[1])[0]<=0)throw new IllegalStateException("Invalid recipe output count");}
        ArrayList<Object[]> ingredients=new ArrayList<Object[]>();Integer w=null,h=null;Boolean mirrored=null;
        if(supported){
            if(vanillaShape||forgeShape){
                w=Integer.valueOf((vanillaShape?width:oreWidth).getInt(recipe));h=Integer.valueOf((vanillaShape?height:oreHeight).getInt(recipe));mirrored=Boolean.valueOf(vanillaShape||oreMirror.getBoolean(recipe));
                Object raw=vanillaShape?grid.get(recipe):oreGrid.invoke(recipe);
                if(!(raw instanceof Object[])||w<1||w>3||h<1||h>3||((Object[])raw).length!=w*h)throw new IllegalStateException("Invalid recipe grid");
                Object[] cells=(Object[])raw;for(int i=0;i<cells.length;i++)if(cells[i]!=null)ingredients.add(ingredient(i+1,cells[i]));
            }else{
                Object raw=vanillaLoose?loose.get(recipe):oreList.invoke(recipe);if(!(raw instanceof List))throw new IllegalStateException("Invalid shapeless recipe ingredients");
                List<?> cells=(List<?>)raw;if(cells.size()>9)throw new IllegalStateException("Recipe exceeds nine ingredients");int i=0;for(Object cell:cells){if(i>=9||cell==null)throw new IllegalStateException("Invalid shapeless recipe ingredient");ingredients.add(ingredient(++i,cell));}
            }
            if(ingredients.isEmpty())throw new IllegalStateException("Empty crafting recipe");
        }
        return new Object[]{Integer.valueOf(index),text(type.getName(),1024,true),kind,Boolean.valueOf(supported),reason,item,w,h,mirrored,supported?ingredients.toArray(new Object[ingredients.size()][]):null};
    }
    public Object[] call()throws Exception {
        prepare(client.getClass().getClassLoader());Object player=playerField.get(client),world=player==null?null:worldField.get(player),registry=registryField.get(null),manager=instance.invoke(null);
        if(manager==null||registry==null)throw new IllegalStateException("Crafting registry unavailable");Object raw=list.invoke(manager);
        if(!(raw instanceof List))throw new IllegalStateException("Invalid crafting recipe list");List<?> recipes=(List<?>)raw;if(recipes.size()>65536)throw new IllegalStateException("Crafting recipe list exceeds 65536");Object[] snapshot=recipes.toArray();if(snapshot.length>65536)throw new IllegalStateException("Crafting recipe list exceeds 65536");
        ArrayList<Object[]> rows=new ArrayList<Object[]>();int total=0;
        for(int i=0;i<snapshot.length;i++){
            Object recipe=snapshot[i];if(!recipeType.isInstance(recipe))throw new IllegalStateException("Invalid crafting recipe");Object result=output.invoke(recipe);
            if(result!=null){if(!stack.isInstance(result))throw new IllegalStateException("Invalid recipe output");Object[] identity=ItemIdentity.read(result);String name=text(identity[1],256,false);if(!filter.isEmpty()&&!filter.equals(name))continue;}else if(!filter.isEmpty())continue;
            if(total++>=offset&&rows.size()<limit)rows.add(copy(i+1,recipe,result));
        }
        if(instance.invoke(null)!=manager||list.invoke(manager)!=recipes||recipes.size()!=snapshot.length||playerField.get(client)!=player||player!=null&&worldField.get(player)!=world||registryField.get(null)!=registry)throw new IllegalStateException("Minecraft crafting context changed during the query");
        for(int i=0;i<snapshot.length;i++)if(recipes.get(i)!=snapshot[i])throw new IllegalStateException("Crafting recipe list changed during the query");
        return new Object[]{rows.toArray(new Object[rows.size()][]),Integer.valueOf(total)};
    }
}
