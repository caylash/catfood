package catfood.runtime.v25;

import java.lang.reflect.Array;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies inventory, equipment and cursor during one client task, without NBT reads. */
public final class InventorySnapshotQuery implements Callable<Object[]> {
    private final Object client,player,world;
    private final Field playerField,worldField;
    public InventorySnapshotQuery(Object client,Field playerField,Object player,Field worldField,Object world){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one})try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(named);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private Object[] copySlots(Object items,int count) throws Exception {
        if(items==null||Array.getLength(items)!=count)throw new IllegalStateException("Invalid inventory slot array");
        Object[] copied=new Object[count];for(int i=0;i<count;i++)copied[i]=ItemData.read(Array.get(items,i));return copied;
    }
    public Object[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the inventory snapshot ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        Object inventory=field(playerType,"inventory","bi","f_29439708").get(player);
        if(inventory==null)throw new IllegalStateException("Minecraft player inventory is unavailable");
        int selected=field(inventoryType,"currentItem","c","f_13682807").getInt(inventory);
        if(selected<0||selected>8)throw new IllegalStateException("Invalid selected hotbar slot");
        Object[] main=copySlots(field(inventoryType,"mainInventory","a","f_35249023").get(inventory),36);
        Object[] armor=copySlots(field(inventoryType,"armorInventory","b","f_52412003").get(inventory),4);
        Object[] held=ItemData.read(method(playerType,"getHeldItem","bA","m_68650840").invoke(player));
        Object[] cursor=ItemData.read(method(inventoryType,"getItemStack","p","m_54140007").invoke(inventory));
        return new Object[]{new int[]{selected},main,armor,held,cursor};
    }
}
