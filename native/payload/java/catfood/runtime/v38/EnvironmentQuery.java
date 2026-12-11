package catfood.runtime.v38;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies biome or light data while the captured client world is still current. */
public final class EnvironmentQuery implements Callable<Object[]> {
    private static Class<?> worldType;
    private static Constructor<?> position;
    private static Method loaded,biome,light;
    private static Field id,name,temperature,rainfall;
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final int x,y,z;
    private final boolean lightOnly;
    public EnvironmentQuery(Object client,Field playerField,Object player,Field worldField,Object world,int x,int y,int z,boolean lightOnly){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.x=x;this.y=y;this.z=z;this.lightOnly=lightOnly;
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
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static synchronized void prepare(ClassLoader loader,boolean lightOnly) throws Exception {
        if(position==null){
            Class<?> w=type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
            Class<?> p=type(loader,"net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356");
            Method nextLoaded=method(w,"isBlockLoaded","a","m_22523433",p,boolean.class);
            Constructor<?> nextPosition=p.getConstructor(int.class,int.class,int.class);
            worldType=w;loaded=nextLoaded;position=nextPosition;
        }
        Class<?> pos=position.getDeclaringClass();
        if(lightOnly&&light==null)light=method(worldType,"getLightFromNeighbors","l","m_71898872",pos);
        if(!lightOnly&&biome==null){
            Class<?> b=type(loader,"net.minecraft.world.biome.BiomeGenBase","ady","net.minecraft.unmapped.C_28105876");
            Method nextBiome=method(worldType,"getBiomeGenForCoords","b","m_25174963",pos);
            Field nextId=field(b,"biomeID","az","f_37435859"),nextName=field(b,"biomeName","ah","f_53376351");
            Field nextTemperature=field(b,"temperature","ap","f_44238893"),nextRainfall=field(b,"rainfall","aq","f_68819846");
            id=nextId;name=nextName;temperature=nextTemperature;rainfall=nextRainfall;biome=nextBiome;
        }
    }
    private void checkContext() throws Exception {
        if(playerField.get(client)!=player)throw new IllegalStateException("Minecraft player changed during the environment query");
        if(worldField.get(player)!=world)throw new IllegalStateException("Minecraft world changed during the environment query");
    }
    public Object[] call() throws Exception {
        checkContext();prepare(player.getClass().getClassLoader(),lightOnly);
        Object pos=position.newInstance(x,y,z);
        if(!Boolean.TRUE.equals(loaded.invoke(world,pos,false))){checkContext();return null;}
        Object[] copy;
        if(lightOnly)copy=new Object[]{new int[]{((Number)light.invoke(world,pos)).intValue()},null,null};
        else {
            Object value=biome.invoke(world,pos);
            if(value==null)throw new IllegalStateException("Missing biome metadata");
            copy=new Object[]{new int[]{id.getInt(value)},name.get(value),new double[]{temperature.getFloat(value),rainfall.getFloat(value)}};
        }
        checkContext();return copy;
    }
}
