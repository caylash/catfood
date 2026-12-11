package catfood.runtime.v16;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Closes only the captured container screen, with an empty carried stack. */
public final class ContainerClose implements Callable<Boolean> {
    private final Object client,player,world,container,screen;
    private final Field playerField,worldField;
    private final int window;
    public ContainerClose(Object client,Field playerField,Object player,Field worldField,Object world,Object container,Object screen,int window) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        this.container=container;this.screen=screen;this.window=window;playerField.setAccessible(true);worldField.setAccessible(true);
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
    public Boolean call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the container close ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> containerType=type("net.minecraft.inventory.Container","xi","net.minecraft.unmapped.C_46053237");
        if(field(playerType,"openContainer","bk","f_25936683").get(player)!=container)throw new IllegalStateException("Minecraft container changed before the close ran");
        if(field(containerType,"windowId","d","f_66294390").getInt(container)!=window)throw new IllegalStateException("Minecraft container window does not match the requested window");
        if(field(playerField.getDeclaringClass(),"currentScreen","m","f_70816363").get(client)!=screen)throw new IllegalStateException("Minecraft screen changed before the container close ran");
        Class<?> guiType=type("net.minecraft.client.gui.inventory.GuiContainer","ayl","net.minecraft.unmapped.C_87711245");
        if(!guiType.isInstance(screen)||field(guiType,"inventorySlots","h","f_76651046").get(screen)!=container)throw new IllegalStateException("The active screen does not belong to the requested container");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        Object inventory=field(playerType,"inventory","bi","f_29439708").get(player);
        if(inventory==null)throw new IllegalStateException("Minecraft player inventory is unavailable");
        if(method(inventoryType,"getItemStack","p","m_54140007").invoke(inventory)!=null)throw new IllegalStateException("Place the cursor item before closing the container");
        method(playerType,"closeScreen","n","m_13107648").invoke(player);return Boolean.TRUE;
    }
}
