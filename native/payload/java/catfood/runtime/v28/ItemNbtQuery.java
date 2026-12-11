package catfood.runtime.v28;

import java.lang.reflect.Array;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies only the stack tag compound; never exposes a live NBT object to Lua. */
public final class ItemNbtQuery implements Callable<String> {
    private final Object client,player,world,container;
    private final Field playerField,worldField;
    private final int source,slot,window;
    public ItemNbtQuery(Object client,Field playerField,Object player,Field worldField,Object world,int source,int slot,Object container,int window) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.source=source;this.slot=slot;this.container=container;this.window=window;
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
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    public String call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the NBT query ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        Object item;
        if(source==4){
            Class<?> containerType=type("net.minecraft.inventory.Container","xi","net.minecraft.unmapped.C_46053237");
            Class<?> slotType=type("net.minecraft.inventory.Slot","yg","net.minecraft.unmapped.C_12356698");
            if(field(playerType,"openContainer","bk","f_25936683").get(player)!=container)throw new IllegalStateException("Minecraft container changed before the NBT query ran");
            if(field(containerType,"windowId","d","f_66294390").getInt(container)!=window)throw new IllegalStateException("Minecraft container window does not match the requested window");
            java.util.List<?> slots=(java.util.List<?>)field(containerType,"inventorySlots","c","f_84566804").get(container);
            if(slots==null||slots.size()>128)throw new IllegalStateException("Invalid NBT container slot array");
            Object target=null;java.util.Set<Integer> seen=new java.util.HashSet<Integer>();
            for(Object entry:slots){
                if(entry==null)throw new IllegalStateException("Missing NBT container slot");
                int id=field(slotType,"slotNumber","e","f_00184299").getInt(entry);
                if(id<0||!seen.add(id))throw new IllegalStateException("Invalid NBT container slot ID");
                if(id==slot)target=entry;
            }
            if(target==null)throw new IllegalArgumentException("Container NBT slot is unavailable");
            item=method(slotType,"getStack","d","m_96527510").invoke(target);
        }else{
            Object inventory=field(playerType,"inventory","bi","f_29439708").get(player);
            if(inventory==null)throw new IllegalStateException("Minecraft player inventory is unavailable");
            if(source==0)item=method(playerType,"getHeldItem","bA","m_68650840").invoke(player);
            else if(source==3)item=method(inventoryType,"getItemStack","p","m_54140007").invoke(inventory);
            else{
                Object items=source==1?field(inventoryType,"mainInventory","a","f_35249023").get(inventory):field(inventoryType,"armorInventory","b","f_52412003").get(inventory);
                if(items==null||slot<0||slot>=Array.getLength(items))throw new IllegalStateException("Item NBT slot is unavailable");
                item=Array.get(items,slot);
            }
        }
        if(item==null)return null;
        Class<?> stackType=type("net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284");
        Object compound=method(stackType,"getTagCompound","o","m_26390291").invoke(item);
        return NbtCopy.readCompound(compound);
    }
}
