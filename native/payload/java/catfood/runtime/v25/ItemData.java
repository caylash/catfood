package catfood.runtime.v25;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/** Shared item-copy contract; cached members retain no stack, player or world. */
public final class ItemData {
    private static Class<?> stackType;
    private static Field count;
    private static Method display,damage,maximum,maxDamage,damageable;
    private static Method method(Class<?> type,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=type.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static synchronized void prepare() throws Exception {
        if(stackType!=null)return;
        Class<?> type=null;
        for(String name:new String[]{"net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284"})try{type=Class.forName(name,false,ItemData.class.getClassLoader());break;}catch(ClassNotFoundException ignored){}
        if(type==null)throw new ClassNotFoundException("Minecraft ItemStack");
        Field nextCount=null;for(String name:new String[]{"stackSize","b","f_60602012"})try{nextCount=type.getDeclaredField(name);break;}catch(NoSuchFieldException ignored){}
        if(nextCount==null)throw new NoSuchFieldException("ItemStack.stackSize");nextCount.setAccessible(true);
        Method nextDisplay=method(type,"getDisplayName","q","m_33380262"),nextDamage=method(type,"getItemDamage","h","m_30227787");
        Method nextMaximum=method(type,"getMaxStackSize","c","m_02549920"),nextMaxDamage=method(type,"getMaxDamage","j","m_74550539"),nextDamageable=method(type,"isItemStackDamageable","e","m_47232453");
        count=nextCount;display=nextDisplay;damage=nextDamage;maximum=nextMaximum;maxDamage=nextMaxDamage;damageable=nextDamageable;stackType=type;
    }
    public static Object[] read(Object item) throws Exception {
        if(item==null)return null;prepare();
        if(!stackType.isInstance(item))throw new IllegalStateException("Invalid item stack type");
        int size=count.getInt(item),wear=((Number)damage.invoke(item)).intValue();
        int stack=((Number)maximum.invoke(item)).intValue(),durability=((Number)maxDamage.invoke(item)).intValue();
        boolean canDamage=(Boolean)damageable.invoke(item);String name=(String)display.invoke(item);
        if(name==null||size<0||stack<=0||durability<0)throw new IllegalStateException("Invalid item metadata");
        return new Object[]{name,new int[]{size,wear,stack,durability,canDamage?1:0},ItemIdentity.read(item)};
    }
}
