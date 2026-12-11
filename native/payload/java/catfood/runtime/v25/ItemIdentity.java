package catfood.runtime.v25;

import java.lang.reflect.Field;
import java.lang.reflect.Method;

/** Caches mapping members, while reading the active registry and item on every call. */
public final class ItemIdentity {
    private static Class<?> stackType;
    private static Field registryField;
    private static Method getItem,getId,getName;
    private static Class<?> type(ClassLoader loader,String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one})try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(named);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(stackType!=null)return;
        Class<?> stack=type(loader,"net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284");
        Class<?> item=type(loader,"net.minecraft.item.Item","zw","net.minecraft.unmapped.C_98888256");
        Class<?> registry=type(loader,"net.minecraft.util.RegistryNamespaced","cx","net.minecraft.unmapped.C_80713356");
        Field nextRegistry=null;
        for(String name:new String[]{"itemRegistry","e","f_01608225"})try{nextRegistry=item.getDeclaredField(name);break;}catch(NoSuchFieldException ignored){}
        if(nextRegistry==null)throw new NoSuchFieldException("Item.itemRegistry");nextRegistry.setAccessible(true);
        Method nextItem=method(stack,"getItem","b","m_23235460"),nextId=method(item,"getIdFromItem","b","m_18004261",item);
        Method nextName=method(registry,"getNameForObject","c","m_55287479",Object.class);
        registryField=nextRegistry;getItem=nextItem;getId=nextId;getName=nextName;stackType=stack;
    }
    public static Object[] read(Object stack) throws Exception {
        if(stack==null)throw new IllegalStateException("Missing item stack");
        prepare(stack.getClass().getClassLoader());
        if(!stackType.isInstance(stack))throw new IllegalStateException("Invalid item stack type");
        Object item=getItem.invoke(stack);
        if(item==null)throw new IllegalStateException("Item stack has no registered item");
        Object registry=registryField.get(null);
        if(registry==null)throw new IllegalStateException("Item registry is unavailable");
        int id=((Number)getId.invoke(null,item)).intValue();
        Object key=getName.invoke(registry,item);String name=key==null?null:key.toString();
        if(id<0||name==null||name.indexOf(':')<=0||name.endsWith(":"))throw new IllegalStateException("Item is not registered with an ID and registry name");
        for(int i=0;i<name.length();i++)if(Character.isISOControl(name.charAt(i)))throw new IllegalStateException("Invalid item registry name");
        return new Object[]{Integer.valueOf(id),name};
    }
}
