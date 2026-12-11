package catfood.runtime.v22;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.FloatBuffer;
import java.nio.IntBuffer;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;

/** A bounded client-thread snapshot of projected, non-player living entities. */
public final class MobQuery implements Callable<double[]> {
    private static Class<?> entityType,livingType;
    private static Field posX,posY,posZ,loadedEntities;
    private static Field[] boxFields;
    private static Method entityBounds,entityAlive;
    private static final Object[] NO_ARGS={};
    private final Object client, player, world;
    private final Field playerField, worldField;
    private final double radius;

    public MobQuery(Object client, Field playerField, Object player, Field worldField, Object world, double radius) {
        this.client=client; this.playerField=playerField; this.player=player;
        this.worldField=worldField; this.world=world; this.radius=radius;
        playerField.setAccessible(true); worldField.setAccessible(true);
    }
    private Class<?> type(String named, String vanilla, String one) throws ClassNotFoundException {
        ClassLoader loader=client.getClass().getClassLoader();
        for(String name:new String[]{named,vanilla,one}) {
            try { return Class.forName(name,false,loader); } catch(ClassNotFoundException ignored) { }
        }
        throw new ClassNotFoundException(named);
    }
    private static Field field(Class<?> owner, Class<?> type, String named, String vanilla, String one) throws Exception {
        for(String name:new String[]{named,vanilla,one}) {
            for(Class<?> current=owner;current!=null;current=current.getSuperclass()) {
                try {
                    Field f=current.getDeclaredField(name);
                    if(f.getType()==type) { f.setAccessible(true); return f; }
                } catch(NoSuchFieldException ignored) { }
            }
        }
        throw new NoSuchFieldException(owner.getName()+"."+named);
    }
    private static Method method(Class<?> owner, String named, String vanilla, String one) throws Exception {
        for(String name:new String[]{named,vanilla,one}) {
            try { Method m=owner.getMethod(name); m.setAccessible(true); return m; }
            catch(NoSuchMethodException ignored) { }
        }
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private void resolveMappings() throws Exception {
        if(entityType!=null)return;
        Class<?> entity=type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> living=type("net.minecraft.entity.EntityLiving","ps","net.minecraft.unmapped.C_21461336");
        Class<?> aabb=type("net.minecraft.util.AxisAlignedBB","aug","net.minecraft.unmapped.C_82690114");
        Class<?> worldType=type("net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
        posX=field(entity,double.class,"posX","s","f_78826675");posY=field(entity,double.class,"posY","t","f_31030949");posZ=field(entity,double.class,"posZ","u","f_97691941");
        entityBounds=method(entity,"getEntityBoundingBox","aR","m_41837471");entityAlive=method(entity,"isEntityAlive","ai","m_48190713");
        boxFields=new Field[]{field(aabb,double.class,"minX","a","f_87518512"),field(aabb,double.class,"minY","b","f_80314167"),field(aabb,double.class,"minZ","c","f_85940458"),
            field(aabb,double.class,"maxX","d","f_89130367"),field(aabb,double.class,"maxY","e","f_98553650"),field(aabb,double.class,"maxZ","f","f_24562106")};
        loadedEntities=field(worldType,List.class,"loadedEntityList","f","f_97717459");
        livingType=living;entityType=entity;
    }
    public static double[] project(double[] box,double[] model,double[] projection,int[] viewport) {
        if(box.length!=6||model.length!=16||projection.length!=16||viewport.length!=4)throw new IllegalArgumentException("Invalid projection inputs");
        double[] result=new double[4];
        return Projection.box(box,Projection.combined(model,projection),viewport,new double[32],result)?result:null;
    }
    public double[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the mob query ran");
        resolveMappings();
        double[] camera=CameraSnapshot.read(client);
        if(camera==null)return new double[]{0,0};
        int[] viewport={0,0,(int)camera[0],(int)camera[1]};
        double cx=camera[2],cy=camera[3],cz=camera[4];
        double x=posX.getDouble(player),y=posY.getDouble(player),z=posZ.getDouble(player);
        List<?> entities=(List<?>)loadedEntities.get(world);
        double[] matrix=Arrays.copyOfRange(camera,5,21),box=new double[6],corners=new double[32],screen=new double[4];
        double[] result=new double[2+128*5];result[0]=viewport[2];result[1]=viewport[3];int count=0;
        for(int i=0;i<Math.min(entities.size(),16384)&&count<128;i++) {
            Object mob=entities.get(i);
            if(!livingType.isInstance(mob)||!Boolean.TRUE.equals(entityAlive.invoke(mob,NO_ARGS)))continue;
            double dx=posX.getDouble(mob)-x,dy=posY.getDouble(mob)-y,dz=posZ.getDouble(mob)-z,distanceSquared=dx*dx+dy*dy+dz*dz;
            if(!Double.isFinite(distanceSquared)||distanceSquared>radius*radius)continue;
            Object bounds=entityBounds.invoke(mob,NO_ARGS);boolean valid=true;
            for(int j=0;j<6;j++){box[j]=boxFields[j].getDouble(bounds)-(j%3==0?cx:j%3==1?cy:cz);valid&=Double.isFinite(box[j]);}
            if(!valid||!Projection.box(box,matrix,viewport,corners,screen))continue;
            for(int j=0;j<4;j++)result[2+count*5+j]=screen[j];result[2+count*5+4]=Math.sqrt(distanceSquared);count++;
        }
        return Arrays.copyOf(result,2+count*5);
    }
}
