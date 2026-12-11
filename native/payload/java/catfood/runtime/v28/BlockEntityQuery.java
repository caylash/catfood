package catfood.runtime.v28;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Map;
import java.util.concurrent.Callable;

public final class BlockEntityQuery implements Callable<Object[]> {
    private static Class<?> worldType,tileType;
    private static Constructor<?> positionConstructor,nbtConstructor;
    private static Field names;
    private static Method loaded,getTile,getWorld,getPosition,invalid,getX,getY,getZ,write;
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final int x,y,z;
    private final boolean includeNbt;
    public BlockEntityQuery(Object client,Field playerField,Object player,Field worldField,Object world,int x,int y,int z,boolean includeNbt){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.x=x;this.y=y;this.z=z;this.includeNbt=includeNbt;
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
    private static synchronized void prepare(ClassLoader loader,boolean full) throws Exception {
        if(worldType==null){
            Class<?> w=type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
            Class<?> t=type(loader,"net.minecraft.tileentity.TileEntity","akw","net.minecraft.unmapped.C_40735137");
            Class<?> p=type(loader,"net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356");
            Constructor<?> pc=p.getConstructor(int.class,int.class,int.class);
            Field registry=null;for(String name:new String[]{"classToNameMap","g","f_10849498"})try{registry=t.getDeclaredField(name);break;}catch(NoSuchFieldException ignored){}
            if(registry==null)throw new NoSuchFieldException("TileEntity.classToNameMap");registry.setAccessible(true);
            Method l=method(w,"isBlockLoaded","a","m_22523433",p,boolean.class),tile=method(w,"getTileEntity","s","m_40611090",p);
            Method tw=method(t,"getWorld","z","m_37972101"),tp=method(t,"getPos","v","m_98430793"),ti=method(t,"isInvalid","x","m_36387514");
            Method px=method(p,"getX","n","m_32364273"),py=method(p,"getY","o","m_62825721"),pz=method(p,"getZ","p","m_23514936");
            positionConstructor=pc;names=registry;loaded=l;getTile=tile;getWorld=tw;getPosition=tp;invalid=ti;getX=px;getY=py;getZ=pz;tileType=t;worldType=w;
        }
        if(full&&write==null){
            Class<?> nbt=type(loader,"net.minecraft.nbt.NBTTagCompound","dn","net.minecraft.unmapped.C_74087615");
            Constructor<?> constructor=nbt.getConstructor();Method writer=method(tileType,"writeToNBT","b","m_55164141",nbt);
            nbtConstructor=constructor;write=writer;
        }
    }
    private void context() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed during the block entity query");
    }
    private boolean valid(Object tile) throws Exception {
        if(tile==null)return false;
        if(!tileType.isInstance(tile))throw new IllegalStateException("Invalid block entity type");
        if((Boolean)invalid.invoke(tile)||getWorld.invoke(tile)!=world)return false;
        Object p=getPosition.invoke(tile);
        return p!=null&&((Number)getX.invoke(p)).intValue()==x&&((Number)getY.invoke(p)).intValue()==y&&((Number)getZ.invoke(p)).intValue()==z;
    }
    public Object[] call() throws Exception {
        context();prepare(client.getClass().getClassLoader(),includeNbt);
        Object position=positionConstructor.newInstance(x,y,z);
        if(!(Boolean)loaded.invoke(world,position,Boolean.FALSE))return null;
        Object tile=getTile.invoke(world,position);if(!valid(tile))return null;
        Object registry=names.get(null);
        if(!(registry instanceof Map))throw new IllegalStateException("Block entity type registry is unavailable");
        Object key=((Map<?,?>)registry).get(tile.getClass());String id=null;
        if(key!=null){
            if(!(key instanceof String)||((String)key).isEmpty())throw new IllegalStateException("Invalid block entity type identifier");
            id=(String)key;if(id.length()>16384)throw new IllegalStateException("Block entity type identifier limit exceeded");for(int i=0;i<id.length();i++)if(Character.isISOControl(id.charAt(i)))throw new IllegalStateException("Invalid block entity type identifier");
        }
        String nbt=null;
        if(includeNbt){
            Object compound=nbtConstructor.newInstance();write.invoke(tile,compound);nbt=NbtCopy.readCompound(compound);
            if(getTile.invoke(world,position)!=tile||!valid(tile))throw new IllegalStateException("Block entity changed while it was copied");
        }
        context();return new Object[]{id,tile.getClass().getName(),nbt};
    }
}
