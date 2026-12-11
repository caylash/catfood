package catfood.runtime.v48;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Callable;

/** Ray traces and copies hit coordinates before releasing the client thread. */
public final class TargetBlockQuery implements Callable<Object[]> {
    private static final Map<Class<?>,Method> rays=new HashMap<>();
    private static Field kind,side,vector;
    private static Field[] vectorFields;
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
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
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
        Class<?> vec=type(loader,"net.minecraft.util.Vec3","aui","net.minecraft.unmapped.C_94584382");
        side=field(hit,"sideHit","b","f_72698539");vector=field(hit,"hitVec","c","f_94083482");
        vectorFields=new Field[]{field(vec,"xCoord","a","f_96140729"),field(vec,"yCoord","b","f_95060918"),field(vec,"zCoord","c","f_88390642")};
        Method nextPos=method(hit,"getBlockPos","a","m_76126067"),nextX=method(pos,"getX","n","m_32364273"),nextY=method(pos,"getY","o","m_62825721"),nextZ=method(pos,"getZ","p","m_23514936");
        position=nextPos;x=nextX;y=nextY;z=nextZ;kind=nextKind;
    }
    private void checkContext() throws Exception {
        if(playerField.get(client)!=player)throw new IllegalStateException("Minecraft player changed during the target query");
        if(worldField.get(player)!=world)throw new IllegalStateException("Minecraft world changed during the target query");
    }
    public Object[] call() throws Exception {
        checkContext();prepare(player.getClass().getClassLoader());
        Object hit=ray(player.getClass()).invoke(player,distance,1.0f);
        checkContext();
        if(hit==null)return new Object[0];
        Object type=kind.get(hit);
        if(!(type instanceof Enum))throw new IllegalStateException("Invalid target hit type");
        if(!"BLOCK".equals(((Enum<?>)type).name()))return new Object[0];
        Object pos=position.invoke(hit);
        if(pos==null)throw new IllegalStateException("Missing target block position");
        int[] copy={((Number)x.invoke(pos)).intValue(),((Number)y.invoke(pos)).intValue(),((Number)z.invoke(pos)).intValue()};
        Object face=side.get(hit),vec=vector.get(hit);
        if(!(face instanceof Enum)||vec==null)throw new IllegalStateException("Missing block hit face or vector");
        String faceName=((Enum<?>)face).name().toLowerCase(java.util.Locale.ROOT);
        if(!java.util.Arrays.asList("down","up","north","south","west","east").contains(faceName))throw new IllegalStateException("Invalid block hit face");
        double[] point=new double[3];for(int i=0;i<3;i++){point[i]=vectorFields[i].getDouble(vec);if(!Double.isFinite(point[i]))throw new IllegalStateException("Non-finite block hit vector");}
        checkContext();return new Object[]{copy,point,faceName};
    }
}
