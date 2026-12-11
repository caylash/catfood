package catfood.runtime.v25;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;

/** Copies active container slots and item metadata while the client owns inventory updates. */
public final class ContainerQuery implements Callable<Object[]> {
    private final Object client,player,world;
    private final Field playerField,worldField;
    public ContainerQuery(Object client,Field playerField,Object player,Field worldField,Object world) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one}) {
            try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        }
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})for(Class<?> current=owner;current!=null;current=current.getSuperclass()) {
            try{Field f=current.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        }
        throw new NoSuchFieldException(owner.getName()+"."+named);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one}) {
            try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        }
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    public Object[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the container query ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> containerType=type("net.minecraft.inventory.Container","xi","net.minecraft.unmapped.C_46053237");
        Class<?> slotType=type("net.minecraft.inventory.Slot","yg","net.minecraft.unmapped.C_12356698");
        Object container=field(playerType,"openContainer","bk","f_25936683").get(player);
        if(container==null)return null;
        int window=field(containerType,"windowId","d","f_66294390").getInt(container);
        List<?> slots=(List<?>)field(containerType,"inventorySlots","c","f_84566804").get(container);
        if(window<0||slots==null||slots.size()>128)throw new IllegalStateException("Invalid active container");
        Object[] result=new Object[slots.size()];Set<Integer> ids=new HashSet<Integer>();
        for(int i=0;i<result.length;i++) {
            Object slot=slots.get(i);if(slot==null)throw new IllegalStateException("Missing container slot");
            int id=field(slotType,"slotNumber","e","f_00184299").getInt(slot);
            if(id<0||!ids.add(id))throw new IllegalStateException("Invalid container slot ID");
            Object item=method(slotType,"getStack","d","m_96527510").invoke(slot);
            result[i]=new Object[]{new int[]{id},ItemData.read(item)};
        }
        return new Object[]{new int[]{window},result};
    }
}
