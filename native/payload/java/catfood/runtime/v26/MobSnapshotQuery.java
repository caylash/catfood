package catfood.runtime.v26;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;

/** Returns at most 128 nearest living mobs, without requiring a rendering context. */
public final class MobSnapshotQuery implements Callable<Object[]> {
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final double radius;
    public MobSnapshotQuery(Object client,Field playerField,Object player,Field worldField,Object world,double radius) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.radius=radius;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        for(String name:new String[]{named,vanilla,one}) {
            try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        }
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner,Class<?> type,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one})for(Class<?> current=owner;current!=null;current=current.getSuperclass()) {
            try{Field f=current.getDeclaredField(name);if(f.getType()==type){f.setAccessible(true);return f;}}catch(NoSuchFieldException ignored){}
        }
        throw new NoSuchFieldException(owner.getName()+"."+named);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one}) {
            try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        }
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    public Object[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the mob snapshot ran");
        Class<?> entity=type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> living=type("net.minecraft.entity.EntityLiving","ps","net.minecraft.unmapped.C_21461336");
        Class<?> aabb=type("net.minecraft.util.AxisAlignedBB","aug","net.minecraft.unmapped.C_82690114");
        Field px=field(entity,double.class,"posX","s","f_78826675"),py=field(entity,double.class,"posY","t","f_31030949"),pz=field(entity,double.class,"posZ","u","f_97691941");
        double x=px.getDouble(player),y=py.getDouble(player),z=pz.getDouble(player);
        Method id=method(entity,"getEntityId","F","m_27036738"),name=method(entity,"getName","e_","m_98997855");
        Method bounds=method(entity,"getEntityBoundingBox","aR","m_41837471"),alive=method(entity,"isEntityAlive","ai","m_48190713");
        Method health=method(living,"getHealth","bn","m_09697920"),maximum=method(living,"getMaxHealth","bu","m_42484344");
        Field[] coordinates={field(aabb,double.class,"minX","a","f_87518512"),field(aabb,double.class,"minY","b","f_80314167"),field(aabb,double.class,"minZ","c","f_85940458"),
            field(aabb,double.class,"maxX","d","f_89130367"),field(aabb,double.class,"maxY","e","f_98553650"),field(aabb,double.class,"maxZ","f","f_24562106")};
        List<?> entities=(List<?>)field(world.getClass(),List.class,"loadedEntityList","f","f_97717459").get(world);
        Object[] result=new Object[128];double[] distances=new double[128];int count=0;
        for(int i=0;i<Math.min(entities.size(),16384);i++) {
            Object mob=entities.get(i);
            if(!living.isInstance(mob)||!Boolean.TRUE.equals(alive.invoke(mob)))continue;
            double mx=px.getDouble(mob),my=py.getDouble(mob),mz=pz.getDouble(mob);
            double distance=Math.sqrt((mx-x)*(mx-x)+(my-y)*(my-y)+(mz-z)*(mz-z));
            if(!Double.isFinite(distance)||distance>radius||(count==128&&distance>=distances[127]))continue;
            double[] data={((Number)id.invoke(mob)).intValue(),mx,my,mz,distance,((Number)health.invoke(mob)).doubleValue(),((Number)maximum.invoke(mob)).doubleValue(),0,0,0,0,0,0};
            Object box=bounds.invoke(mob);for(int j=0;j<6;j++)data[7+j]=coordinates[j].getDouble(box);
            for(double value:data)if(!Double.isFinite(value))throw new IllegalStateException("Non-finite mob snapshot field");
            String label=(String)name.invoke(mob);if(label==null)throw new IllegalStateException("Missing mob name");
            int at=count;while(at>0&&distances[at-1]>distance)at--;
            int end=Math.min(count,127);for(int j=end;j>at;j--){result[j]=result[j-1];distances[j]=distances[j-1];}
            result[at]=new Object[]{label,data,EntityTypes.entity(mob)};distances[at]=distance;if(count<128)count++;
        }
        return Arrays.copyOf(result,count);
    }
}
