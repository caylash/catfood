package catfood.runtime.v36;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Callable;

/** Ray traces and copies hit coordinates before releasing the client thread. */
public final class TargetBlockQuery implements Callable<int[]> {
    private static final Map<Class<?>,Method> rays=new HashMap<>();
    private static Field kind;
    private static Method position,x,y,z;
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final double distance;
    public TargetBlockQuery(Object client,Field playerField,Object player,Field worldField,Object world,double distance){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.distance=distance;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Class<?> type(ClassLoader loader,String... names) throws ClassNotFoundException {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static synchronized Method ray(Class<?> playerType) throws Exception {
        Method value=rays.get(playerType);
        if(value==null){value=method(playerType,"rayTrace","a","m_85711859",double.class,float.class);rays.put(playerType,value);}
        return value;
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(kind!=null)return;
        Class<?> hit=type(loader,"net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288");
        Class<?> pos=type(loader,"net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356");
        Field nextKind=null;
        for(String name:new String[]{"typeOfHit","a","f_92820457"})try{nextKind=hit.getDeclaredField(name);nextKind.setAccessible(true);break;}catch(NoSuchFieldException ignored){}
        if(nextKind==null)throw new NoSuchFieldException("typeOfHit");
        Method nextPos=method(hit,"getBlockPos","a","m_76126067"),nextX=method(pos,"getX","n","m_32364273"),nextY=method(pos,"getY","o","m_62825721"),nextZ=method(pos,"getZ","p","m_23514936");
        position=nextPos;x=nextX;y=nextY;z=nextZ;kind=nextKind;
    }
    private void checkContext() throws Exception {
        if(playerField.get(client)!=player)throw new IllegalStateException("Minecraft player changed during the target query");
        if(worldField.get(player)!=world)throw new IllegalStateException("Minecraft world changed during the target query");
    }
    public int[] call() throws Exception {
        checkContext();prepare(player.getClass().getClassLoader());
        Object hit=ray(player.getClass()).invoke(player,distance,1.0f);
        checkContext();
        if(hit==null)return new int[0];
        Object type=kind.get(hit);
        if(!(type instanceof Enum))throw new IllegalStateException("Invalid target hit type");
        if(!"BLOCK".equals(((Enum<?>)type).name()))return new int[0];
        Object pos=position.invoke(hit);
        if(pos==null)throw new IllegalStateException("Missing target block position");
        int[] copy={((Number)x.invoke(pos)).intValue(),((Number)y.invoke(pos)).intValue(),((Number)z.invoke(pos)).intValue()};
        checkContext();return copy;
    }
}
