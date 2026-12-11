package catfood.runtime.v18;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Uses the normal controller with the captured held stack and crosshair target. */
public final class Interaction implements Callable<Boolean> {
    private final Object client,player,world,inventory,held,target;
    private final Field playerField,worldField;
    private final int slot,action;
    public Interaction(Object client,Field playerField,Object player,Field worldField,Object world,int action) throws Exception {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.action=action;
        playerField.setAccessible(true);worldField.setAccessible(true);
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        inventory=field(playerType,"inventory","bi","f_29439708").get(player);
        if(inventory==null)throw new IllegalStateException("Minecraft player inventory is unavailable");
        slot=field(type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771"),"currentItem","c","f_13682807").getInt(inventory);
        held=method(playerType,"getHeldItem","bA","m_68650840").invoke(player);
        target=action==1?field(playerField.getDeclaringClass(),"objectMouseOver","s","f_81460813").get(client):null;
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
    public Boolean call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the interaction ran");
        Class<?> playerType=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        if(field(playerType,"inventory","bi","f_29439708").get(player)!=inventory||field(inventoryType,"currentItem","c","f_13682807").getInt(inventory)!=slot||method(playerType,"getHeldItem","bA","m_68650840").invoke(player)!=held)throw new IllegalStateException("Minecraft held item changed before the interaction ran");
        if(field(playerField.getDeclaringClass(),"currentScreen","m","f_70816363").get(client)!=null)throw new IllegalStateException("Close the Minecraft screen before interacting");
        Class<?> controllerType=type("net.minecraft.client.multiplayer.PlayerControllerMP","bda","net.minecraft.unmapped.C_34267874");
        Class<?> worldType=type("net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
        Class<?> stackType=type("net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284");
        Object controller=field(playerField.getDeclaringClass(),"playerController","c","f_17639899").get(client);
        if(controller==null)throw new IllegalStateException("Minecraft player controller is unavailable");
        if(action==0){
            if(held==null)return Boolean.FALSE;
            return (Boolean)method(controllerType,"sendUseItem","a","m_85917970",playerType,worldType,stackType).invoke(controller,player,world,held);
        }
        if(field(playerField.getDeclaringClass(),"objectMouseOver","s","f_81460813").get(client)!=target)throw new IllegalStateException("Minecraft crosshair target changed before the interaction ran");
        if(target==null)return Boolean.FALSE;
        Class<?> hitType=type("net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288");
        if(!"BLOCK".equals(String.valueOf(field(hitType,"typeOfHit","a","f_92820457").get(target))))return Boolean.FALSE;
        Class<?> posType=type("net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356");
        Class<?> faceType=type("net.minecraft.util.EnumFacing","cq","net.minecraft.unmapped.C_28786548");
        Class<?> vecType=type("net.minecraft.util.Vec3","aui","net.minecraft.unmapped.C_94584382");
        Object pos=method(hitType,"getBlockPos","a","m_76126067").invoke(target);
        Object face=field(hitType,"sideHit","b","f_72698539").get(target),vec=field(hitType,"hitVec","c","f_94083482").get(target);
        if(pos==null||face==null||vec==null)throw new IllegalStateException("Incomplete Minecraft block hit");
        if(!(Boolean)method(worldType,"isBlockLoaded","a","m_22523433",posType,boolean.class).invoke(world,pos,false))return Boolean.FALSE;
        Class<?> entityType=type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        double x=field(vecType,"xCoord","a","f_96140729").getDouble(vec)-field(entityType,"posX","s","f_78826675").getDouble(player);
        double y=field(vecType,"yCoord","b","f_95060918").getDouble(vec)-field(entityType,"posY","t","f_31030949").getDouble(player)-((Number)method(playerType,"getEyeHeight","aS","m_75246573").invoke(player)).doubleValue();
        double z=field(vecType,"zCoord","c","f_88390642").getDouble(vec)-field(entityType,"posZ","u","f_97691941").getDouble(player);
        double reach=((Number)method(controllerType,"getBlockReachDistance","d","m_36718273").invoke(controller)).doubleValue();
        double distance=x*x+y*y+z*z;
        if(Double.isNaN(distance)||Double.isInfinite(distance)||!(reach>0)||Double.isInfinite(reach))throw new IllegalStateException("Invalid Minecraft interaction coordinates");
        if(distance>reach*reach)return Boolean.FALSE;
        Class<?> clientPlayer=type("net.minecraft.client.entity.EntityPlayerSP","bew","net.minecraft.unmapped.C_57778754");
        Class<?> clientWorld=type("net.minecraft.client.multiplayer.WorldClient","bdb","net.minecraft.unmapped.C_34399650");
        return (Boolean)method(controllerType,"onPlayerRightClick","a","m_10759796",clientPlayer,clientWorld,stackType,posType,faceType,vecType).invoke(controller,player,world,held,pos,face,vec);
    }
}
