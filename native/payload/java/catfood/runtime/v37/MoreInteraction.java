package catfood.runtime.v37;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

public final class MoreInteraction implements Callable<Boolean> {
    private final Object client,player,world,inventory,held,target,entity,hit;
    private final Field playerField,worldField;
    private final int action,slot;
    public MoreInteraction(Object client,Field playerField,Object player,Field worldField,Object world,int action) throws Exception {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.action=action;
        playerField.setAccessible(true);worldField.setAccessible(true);
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        inventory=field(playerType,"inventory","bi","f_29439708").get(player);
        if(inventory==null)throw new IllegalStateException("Minecraft player inventory is unavailable");
        slot=field(type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771"),"currentItem","c","f_13682807").getInt(inventory);
        held=method(playerType,"getHeldItem","bA","m_68650840").invoke(player);
        target=(action==3||action==5)?field(playerField.getDeclaringClass(),"objectMouseOver","s","f_81460813").get(client):null;
        entity=target==null?null:field(type("net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288"),"entityHit","d","f_38514196").get(target);
        hit=action==3&&target!=null?field(type("net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288"),"hitVec","c","f_94083482").get(target):null;
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one})try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(named);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private void checkHeldContext(Class<?> playerType,Class<?> inventoryType) throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the interaction ran");
        if(field(playerType,"inventory","bi","f_29439708").get(player)!=inventory||field(inventoryType,"currentItem","c","f_13682807").getInt(inventory)!=slot||method(playerType,"getHeldItem","bA","m_68650840").invoke(player)!=held)throw new IllegalStateException("Minecraft held item changed before the interaction ran");
    }
    private void checkEntityContext(Class<?> playerType,Class<?> inventoryType,Class<?> hitType,Object controller) throws Exception {
        checkHeldContext(playerType,inventoryType);
        if(field(playerField.getDeclaringClass(),"playerController","c","f_17639899").get(client)!=controller||field(playerField.getDeclaringClass(),"currentScreen","m","f_70816363").get(client)!=null||field(playerField.getDeclaringClass(),"objectMouseOver","s","f_81460813").get(client)!=target||field(hitType,"entityHit","d","f_38514196").get(target)!=entity||field(hitType,"hitVec","c","f_94083482").get(target)!=hit)throw new IllegalStateException("Minecraft entity interaction context changed");
    }
    public Boolean call() throws Exception {
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        checkHeldContext(playerType,inventoryType);
        if(action!=2&&field(playerField.getDeclaringClass(),"currentScreen","m","f_70816363").get(client)!=null)throw new IllegalStateException("Close the Minecraft screen before interacting");
        Class<?> controllerType=type("net.minecraft.client.multiplayer.PlayerControllerMP","bda","net.minecraft.unmapped.C_34267874");
        Object controller=field(playerField.getDeclaringClass(),"playerController","c","f_17639899").get(client);
        if(controller==null)throw new IllegalStateException("Minecraft player controller is unavailable");
        if(action==2){method(controllerType,"onStoppedUsingItem","c","m_19215196",playerType).invoke(controller,player);return Boolean.TRUE;}
        if(action==6||action==7){
            if(held==null)return Boolean.FALSE;
            int count=field(type("net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284"),"stackSize","b","f_60602012").getInt(held);
            if(count<0)throw new IllegalStateException("Invalid held item count");
            if(count==0)return Boolean.FALSE;
            method(player.getClass(),"dropOneItem","a","m_15592321",boolean.class).invoke(player,action==7);return Boolean.TRUE;
        }
        if(action==4){
            Class<?> gui=type("net.minecraft.client.gui.inventory.GuiInventory","azc","net.minecraft.unmapped.C_85589673");
            Class<?> screen=type("net.minecraft.client.gui.GuiScreen","axu","net.minecraft.unmapped.C_85740840");
            Object inventoryScreen=gui.getConstructor(playerType).newInstance(player);
            method(playerField.getDeclaringClass(),"displayGuiScreen","a","m_52715402",screen).invoke(client,inventoryScreen);return Boolean.TRUE;
        }
        if(field(playerField.getDeclaringClass(),"objectMouseOver","s","f_81460813").get(client)!=target)throw new IllegalStateException("Minecraft crosshair target changed before the interaction ran");
        if(target==null||entity==null||entity==player)return Boolean.FALSE;
        Class<?> hitType=type("net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288");
        if(field(hitType,"entityHit","d","f_38514196").get(target)!=entity)throw new IllegalStateException("Minecraft entity target changed before the interaction ran");
        if(!"ENTITY".equals(String.valueOf(field(hitType,"typeOfHit","a","f_92820457").get(target))))return Boolean.FALSE;
        Class<?> entityType=type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        if(field(entityType,"worldObj","o","f_94306729").get(entity)!=world||!Boolean.TRUE.equals(method(entityType,"isEntityAlive","ai","m_48190713").invoke(entity)))return Boolean.FALSE;
        Class<?> boxType=type("net.minecraft.util.AxisAlignedBB","aug","net.minecraft.unmapped.C_82690114");
        Object box=method(entityType,"getEntityBoundingBox","aR","m_41837471").invoke(entity);
        if(box==null)throw new IllegalStateException("Missing entity interaction bounds");
        double[] eye={field(entityType,"posX","s","f_78826675").getDouble(player),field(entityType,"posY","t","f_31030949").getDouble(player)+((Number)method(playerType,"getEyeHeight","aS","m_75246573").invoke(player)).doubleValue(),field(entityType,"posZ","u","f_97691941").getDouble(player)};
        String[][] names={{"minX","a","f_87518512"},{"minY","b","f_80314167"},{"minZ","c","f_85940458"},{"maxX","d","f_89130367"},{"maxY","e","f_98553650"},{"maxZ","f","f_24562106"}};
        double distance=0;
        for(int i=0;i<3;i++){
            double minimum=field(boxType,names[i][0],names[i][1],names[i][2]).getDouble(box),maximum=field(boxType,names[i+3][0],names[i+3][1],names[i+3][2]).getDouble(box);
            if(!Double.isFinite(eye[i])||!Double.isFinite(minimum)||!Double.isFinite(maximum)||minimum>maximum)throw new IllegalStateException("Invalid entity interaction bounds");
            double delta=Math.max(0,Math.max(minimum-eye[i],eye[i]-maximum));distance+=delta*delta;
        }
        boolean extended=(Boolean)method(controllerType,"extendedReach","i","m_13345205").invoke(controller);
        if(distance>(extended?36:9))return Boolean.FALSE;
        if(action==5){
            Method swing=method(player.getClass(),"swingItem","bw","m_68509015");
            Method attack=method(controllerType,"attackEntity","a","m_41462154",playerType,entityType);
            swing.invoke(player);
            if(playerField.get(client)!=player||worldField.get(player)!=world||field(playerField.getDeclaringClass(),"objectMouseOver","s","f_81460813").get(client)!=target||field(hitType,"entityHit","d","f_38514196").get(target)!=entity||field(playerField.getDeclaringClass(),"currentScreen","m","f_70816363").get(client)!=null)throw new IllegalStateException("Minecraft interaction context changed while swinging");
            attack.invoke(controller,player,entity);return Boolean.TRUE;
        }
        if(hit==null)throw new IllegalStateException("Missing entity interaction hit position");
        Class<?> vectorType=type("net.minecraft.util.Vec3","aui","net.minecraft.unmapped.C_94584382");
        for(String[] axis:new String[][]{{"xCoord","a","f_96140729"},{"yCoord","b","f_95060918"},{"zCoord","c","f_88390642"}})if(!Double.isFinite(field(vectorType,axis[0],axis[1],axis[2]).getDouble(hit)))throw new IllegalStateException("Invalid entity interaction hit position");
        Method precise;
        try{precise=controllerType.getMethod("func_178894_a",playerType,entityType,hitType);precise.setAccessible(true);}
        catch(NoSuchMethodException missing){precise=method(controllerType,"isPlayerRightClickingOnEntity","a","m_71565527",playerType,entityType,hitType);}
        Method fallback=method(controllerType,"interactWithEntitySendPacket","b","m_00790586",playerType,entityType);
        checkEntityContext(playerType,inventoryType,hitType,controller);
        if(Boolean.TRUE.equals(precise.invoke(controller,player,entity,target)))return Boolean.TRUE;
        checkEntityContext(playerType,inventoryType,hitType,controller);
        return (Boolean)fallback.invoke(controller,player,entity);
    }
}
