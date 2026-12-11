package catfood.runtime.v14;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;
import java.util.concurrent.Callable;

/** Calls the normal controller only after checking the captured player, world and container. */
public final class ContainerAction implements Callable<Boolean> {
    private final Object client,player,world,container;
    private final Field playerField,worldField;
    private final int window,slot,button,mode;
    public ContainerAction(Object client,Field playerField,Object player,Field worldField,Object world,Object container,int window,int slot,int button,int mode) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.container=container;
        this.window=window;this.slot=slot;this.button=button;this.mode=mode;playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one})try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(owner.getName()+"."+named);
    }
    public Boolean call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the container action ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> containerType=type("net.minecraft.inventory.Container","xi","net.minecraft.unmapped.C_46053237");
        Class<?> slotType=type("net.minecraft.inventory.Slot","yg","net.minecraft.unmapped.C_12356698");
        if(field(playerType,"openContainer","bk","f_25936683").get(player)!=container)throw new IllegalStateException("Minecraft container changed before the action ran");
        if(field(containerType,"windowId","d","f_66294390").getInt(container)!=window)throw new IllegalStateException("Minecraft container window does not match the requested window");
        List<?> slots=(List<?>)field(containerType,"inventorySlots","c","f_84566804").get(container);
        if(slots==null||slot<0||slot>=slots.size())throw new IllegalArgumentException("Container slot is unavailable");
        Object target=slots.get(slot);
        if(target==null||field(slotType,"slotNumber","e","f_00184299").getInt(target)!=slot)throw new IllegalStateException("Inconsistent container slot mapping");
        Object controller=field(playerField.getDeclaringClass(),"playerController","c","f_17639899").get(client);
        if(controller==null)throw new IllegalStateException("Minecraft player controller is unavailable");
        Class<?> controllerType=type("net.minecraft.client.multiplayer.PlayerControllerMP","bda","net.minecraft.unmapped.C_34267874");
        Method action=null;
        for(String name:new String[]{"windowClick","a","m_01117962"})try{action=controllerType.getMethod(name,int.class,int.class,int.class,int.class,playerType);break;}catch(NoSuchMethodException ignored){}
        if(action==null)throw new NoSuchMethodException("Minecraft windowClick");
        action.setAccessible(true);action.invoke(controller,window,slot,button,mode,player);return Boolean.TRUE;
    }
}
