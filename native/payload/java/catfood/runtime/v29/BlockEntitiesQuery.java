package catfood.runtime.v29;
import catfood.runtime.v28.BlockEntityQuery;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.concurrent.Callable;

/** Selects loaded candidates once, then reuses the point query's metadata contract. */
public final class BlockEntitiesQuery implements Callable<Object[]> {
    private static Field tiles,px,py,pz;
    private static Class<?> tileType;
    private static Method getWorld,getPosition,invalid,getX,getY,getZ,loaded;
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final double radius;
    public BlockEntitiesQuery(Object client,Field playerField,Object player,Field worldField,Object world,double radius){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.radius=radius;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Class<?> type(ClassLoader loader,String... names) throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(tiles!=null)return;
        Class<?> w=type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
        Class<?> e=type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> t=type(loader,"net.minecraft.tileentity.TileEntity","akw","net.minecraft.unmapped.C_40735137");
        Class<?> p=type(loader,"net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356");
        Field list=field(w,"loadedTileEntityList","h","f_26916838");
        Field x=field(e,"posX","s","f_78826675"),y=field(e,"posY","t","f_31030949"),z=field(e,"posZ","u","f_97691941");
        Method tw=method(t,"getWorld","z","m_37972101"),tp=method(t,"getPos","v","m_98430793"),ti=method(t,"isInvalid","x","m_36387514");
        Method gx=method(p,"getX","n","m_32364273"),gy=method(p,"getY","o","m_62825721"),gz=method(p,"getZ","p","m_23514936");
        Method l=method(w,"isBlockLoaded","a","m_22523433",p,boolean.class);
        px=x;py=y;pz=z;tileType=t;getWorld=tw;getPosition=tp;invalid=ti;getX=gx;getY=gy;getZ=gz;loaded=l;tiles=list;
    }
    private void context() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed during the block entity list query");
    }
    private static boolean before(double distance,int[] position,double other,int[] next){
        if(distance!=other)return distance<other;
        for(int axis=0;axis<3;axis++)if(position[axis]!=next[axis])return position[axis]<next[axis];
        return false;
    }
    public Object[] call() throws Exception {
        context();prepare(client.getClass().getClassLoader());
        if(!Double.isFinite(radius)||radius<=0||radius>128)throw new IllegalArgumentException("Invalid block entity radius");
        double x=px.getDouble(player),y=py.getDouble(player),z=pz.getDouble(player);
        if(!Double.isFinite(x)||!Double.isFinite(y)||!Double.isFinite(z))throw new IllegalStateException("Non-finite player position");
        Object value=tiles.get(world);if(!(value instanceof List))throw new IllegalStateException("Loaded block entity list is unavailable");
        List<?> list=(List<?>)value;if(list.size()>65536)throw new IllegalStateException("Loaded block entity scan limit exceeded");
        int[][] positions=new int[128][];double[] distances=new double[128];int count=0,scanned=0;
        IdentityHashMap<Object,Boolean> seen=new IdentityHashMap<Object,Boolean>();HashSet<String> occupied=new HashSet<String>();
        for(Object tile:list){
            if(++scanned>65536)throw new IllegalStateException("Loaded block entity scan limit exceeded");
            if(tile==null||seen.put(tile,Boolean.TRUE)!=null)continue;
            if(!tileType.isInstance(tile))throw new IllegalStateException("Invalid loaded block entity entry");
            if((Boolean)invalid.invoke(tile)||getWorld.invoke(tile)!=world)continue;
            Object p=getPosition.invoke(tile);if(p==null)continue;
            int[] pos={((Number)getX.invoke(p)).intValue(),((Number)getY.invoke(p)).intValue(),((Number)getZ.invoke(p)).intValue()};
            if(pos[0]<-30000000||pos[0]>29999999||pos[1]<0||pos[1]>255||pos[2]<-30000000||pos[2]>29999999)continue;
            double dx=pos[0]+.5-x,dy=pos[1]+.5-y,dz=pos[2]+.5-z,distance=dx*dx+dy*dy+dz*dz;
            if(distance>radius*radius||!(Boolean)loaded.invoke(world,p,Boolean.FALSE)||!occupied.add(pos[0]+","+pos[1]+","+pos[2]))continue;
            int at=0;while(at<count&&!before(distance,pos,distances[at],positions[at]))at++;
            if(at==128)continue;
            int moved=Math.min(count,127)-at;
            if(moved>0){System.arraycopy(positions,at,positions,at+1,moved);System.arraycopy(distances,at,distances,at+1,moved);}
            positions[at]=pos;distances[at]=distance;if(count<128)count++;
        }
        ArrayList<Object[]> records=new ArrayList<Object[]>();ArrayList<int[]> points=new ArrayList<int[]>();double[] ranges=new double[count];
        for(int i=0;i<count;i++){
            int[] p=positions[i];Object[] record=new BlockEntityQuery(client,playerField,player,worldField,world,p[0],p[1],p[2],false).call();
            if(record!=null){ranges[records.size()]=Math.sqrt(distances[i]);records.add(record);points.add(p);}
        }
        context();double[] actual=new double[records.size()];System.arraycopy(ranges,0,actual,0,actual.length);
        return new Object[]{records.toArray(new Object[records.size()][]),points.toArray(new int[points.size()][]),actual};
    }
}
