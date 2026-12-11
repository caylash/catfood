package catfood.runtime.v34;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies world state in one client task, before another game update can run. */
public final class WorldQuery implements Callable<long[]> {
    private static Method[] bindings;
    private final Object client,player,world;
    private final Field playerField,worldField;
    public WorldQuery(Object client,Field playerField,Object player,Field worldField,Object world) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Class<?> type(ClassLoader loader,String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one}) {
            try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        }
        throw new ClassNotFoundException(named);
    }
    private static Method method(Class<?> owner,Class<?> returns,String named,String vanilla,String one) throws Exception {
        Method[] methods=owner.getMethods();
        for(String name:new String[]{named,vanilla,one})for(Method m:methods) {
            if(m.getName().equals(name)&&m.getReturnType()==returns&&m.getParameterTypes().length==0){m.setAccessible(true);return m;}
        }
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(bindings!=null)return;
        Class<?> type=type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
        Class<?> difficultyType=type(loader,"net.minecraft.world.EnumDifficulty","oj","net.minecraft.unmapped.C_57526564");
        bindings=new Method[]{
            method(type,long.class,"getWorldTime","L","m_08839739"),
            method(type,long.class,"getTotalWorldTime","K","m_13949261"),
            method(type,boolean.class,"isRaining","S","m_68511828"),
            method(type,boolean.class,"isThundering","R","m_44230367"),
            method(type,boolean.class,"isDaytime","w","m_55681841"),
            method(type,difficultyType,"getDifficulty","aa","m_94969461"),
            method(difficultyType,int.class,"getDifficultyId","a","m_51872024")};
    }
    public long[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the world snapshot ran");
        prepare(client.getClass().getClassLoader());
        long time=((Number)bindings[0].invoke(world)).longValue();
        long total=((Number)bindings[1].invoke(world)).longValue();
        boolean raining=(Boolean)bindings[2].invoke(world),thundering=(Boolean)bindings[3].invoke(world),daytime=(Boolean)bindings[4].invoke(world);
        Object difficulty=bindings[5].invoke(world);
        if(difficulty==null)throw new IllegalStateException("Missing world difficulty");
        int id=((Number)bindings[6].invoke(difficulty)).intValue();
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed during the world snapshot");
        return new long[]{time,total,raining?1:0,thundering?1:0,daytime?1:0,id};
    }
}
