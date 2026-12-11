package catfood.runtime.v25;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies the carried cursor stack before another inventory update can run. */
public final class CursorQuery implements Callable<Object[]> {
    private final Object client,player,world;
    private final Field playerField,worldField;
    public CursorQuery(Object client,Field playerField,Object player,Field worldField,Object world) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one})try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(owner.getName()+"."+named);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    public Object[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the cursor query ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        Object inventory=field(playerType,"inventory","bi","f_29439708").get(player);
        if(inventory==null)throw new IllegalStateException("Minecraft player inventory is unavailable");
        Object item=method(inventoryType,"getItemStack","p","m_54140007").invoke(inventory);
        return ItemData.read(item);
    }
}
