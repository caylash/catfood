package catfood.runtime.v26;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/** Caches mapping members while resolving each block/entity's current registry label. */
public final class EntityTypes {
    private static Field blockRegistry;
    private static Method blockName,entityString;
    private static Class<?> entityBase;
    private static Class<?> type(ClassLoader loader,String... names) throws ClassNotFoundException {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static synchronized void prepareBlock(ClassLoader loader) throws Exception {
        if(blockRegistry!=null)return;
        Class<?> base=type(loader,"net.minecraft.block.Block","afh","net.minecraft.unmapped.C_81592558");
        Field next=null;for(String name:new String[]{"blockRegistry","c","f_83036452"})try{next=base.getDeclaredField(name);break;}catch(NoSuchFieldException ignored){}
        if(next==null)throw new NoSuchFieldException("Block.blockRegistry");next.setAccessible(true);
        Method nextName=method(next.getType(),"getNameForObject","c","m_55287479",Object.class);
        blockName=nextName;blockRegistry=next;
    }
    private static synchronized void prepareEntity(ClassLoader loader) throws Exception {
        if(entityBase!=null)return;
        Class<?> base=type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> registry=type(loader,"net.minecraft.entity.EntityList","pm","net.minecraft.unmapped.C_72103717");
        Method next=method(registry,"getEntityString","b","m_81044490",base);
        entityString=next;entityBase=base;
    }
    private static String label(Object key) {
        if(key==null)return null;String text=key.toString();
        if(text.isEmpty())throw new IllegalStateException("Empty registry type name");
        for(int i=0;i<text.length();i++)if(Character.isISOControl(text.charAt(i)))throw new IllegalStateException("Invalid registry type name");
        return text;
    }
    public static String block(Object block) throws Exception {
        prepareBlock(block.getClass().getClassLoader());
        Object registry=blockRegistry.get(null);
        if(registry==null)throw new IllegalStateException("Block registry is unavailable");
        String name=label(blockName.invoke(registry,block));
        if(name==null||name.indexOf(':')<=0||name.endsWith(":"))throw new IllegalStateException("Block is not registered");
        return name;
    }
    public static Object[] entity(Object entity) throws Exception {
        prepareEntity(entity.getClass().getClassLoader());
        Object key=entityString.invoke(null,entity);
        return new Object[]{label(key),entity.getClass().getName()};
    }
}
