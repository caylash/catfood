package catfood.runtime.v5;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.FloatBuffer;
import java.nio.IntBuffer;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;

/** A bounded client-thread snapshot of projected, non-player living entities. */
public final class MobQuery implements Callable<double[]> {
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
    private static double[] transform(double[] m,double x,double y,double z,double w) {
        return new double[]{m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,
            m[2]*x+m[6]*y+m[10]*z+m[14]*w,m[3]*x+m[7]*y+m[11]*z+m[15]*w};
    }
    /** Clip depth before projecting; clamp the resulting rectangle to the viewport. */
    public static double[] project(double[] box,double[] model,double[] projection,int[] viewport) {
        if(box.length!=6||model.length!=16||projection.length!=16||viewport.length!=4) throw new IllegalArgumentException("Invalid projection inputs");
        double[][] corners=new double[8][];
        for(int i=0;i<8;i++) {
            double[] eye=transform(model,box[(i&1)==0?0:3],box[(i&2)==0?1:4],box[(i&4)==0?2:5],1);
            corners[i]=transform(projection,eye[0],eye[1],eye[2],eye[3]);
        }
        double minX=Double.POSITIVE_INFINITY,minY=minX,maxX=-minX,maxY=-minX;
        for(int i=0;i<8;i++) for(int bit=1;bit<=4;bit*=2) {
            if((i&bit)!=0) continue;
            double[] a=corners[i],b=corners[i|bit]; double lo=0,hi=1;
            for(int plane=4;plane<6&&lo<=hi;plane++) {
                int axis=plane/2; double sign=(plane&1)==0?1:-1;
                double av=a[3]+sign*a[axis],bv=b[3]+sign*b[axis];
                if(av<0&&bv<0) { lo=2; break; }
                if(av<0)lo=Math.max(lo,av/(av-bv));
                else if(bv<0)hi=Math.min(hi,av/(av-bv));
            }
            if(lo>hi)continue;
            for(double t:new double[]{lo,hi}) {
                double w=a[3]+t*(b[3]-a[3]); if(w<=1e-8)continue;
                double x=(a[0]+t*(b[0]-a[0]))/w,y=(a[1]+t*(b[1]-a[1]))/w;
                x=(x+1)*viewport[2]/2+viewport[0]; y=viewport[3]-(y+1)*viewport[3]/2-viewport[1];
                minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
            }
        }
        minX=Math.max(0,minX);minY=Math.max(0,minY);maxX=Math.min(viewport[2],maxX);maxY=Math.min(viewport[3],maxY);
        if(!Double.isFinite(minX)||maxX<=minX||maxY<=minY)return null;
        return new double[]{minX,minY,maxX,maxY};
    }
    public double[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world) throw new IllegalStateException("Minecraft player or world changed before the mob query ran");
        Class<?> entity=type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> living=type("net.minecraft.entity.EntityLiving","ps","net.minecraft.unmapped.C_21461336");
        Class<?> info=type("net.minecraft.client.renderer.ActiveRenderInfo","auz","net.minecraft.unmapped.C_93577926");
        Class<?> aabb=type("net.minecraft.util.AxisAlignedBB","aug","net.minecraft.unmapped.C_82690114");
        FloatBuffer modelBuffer=(FloatBuffer)field(info,FloatBuffer.class,"MODELVIEW","b","f_67310505").get(null);
        FloatBuffer projectionBuffer=(FloatBuffer)field(info,FloatBuffer.class,"PROJECTION","c","f_04121695").get(null);
        IntBuffer viewportBuffer=(IntBuffer)field(info,IntBuffer.class,"VIEWPORT","a","f_19076117").get(null);
        double[] model=new double[16],projection=new double[16]; int[] viewport=new int[4];
        for(int i=0;i<16;i++){model[i]=modelBuffer.get(i);projection[i]=projectionBuffer.get(i);}
        for(int i=0;i<4;i++)viewport[i]=viewportBuffer.get(i);
        if(viewport[0]!=0||viewport[1]!=0||viewport[2]<=0||viewport[3]<=0||viewport[2]>32768||viewport[3]>32768)return new double[]{0,0};
        Object manager=method(client.getClass(),"getRenderManager","af","m_64046137").invoke(client);
        double cx=field(manager.getClass(),double.class,"renderPosX","o","f_68565178").getDouble(manager);
        double cy=field(manager.getClass(),double.class,"renderPosY","p","f_74828668").getDouble(manager);
        double cz=field(manager.getClass(),double.class,"renderPosZ","q","f_85791452").getDouble(manager);
        Field px=field(entity,double.class,"posX","s","f_78826675"),py=field(entity,double.class,"posY","t","f_31030949"),pz=field(entity,double.class,"posZ","u","f_97691941");
        double x=px.getDouble(player),y=py.getDouble(player),z=pz.getDouble(player);
        Method bounds=method(entity,"getEntityBoundingBox","aR","m_41837471"),alive=method(entity,"isEntityAlive","ai","m_48190713");
        Field[] coordinates={field(aabb,double.class,"minX","a","f_87518512"),field(aabb,double.class,"minY","b","f_80314167"),field(aabb,double.class,"minZ","c","f_85940458"),
            field(aabb,double.class,"maxX","d","f_89130367"),field(aabb,double.class,"maxY","e","f_98553650"),field(aabb,double.class,"maxZ","f","f_24562106")};
        List<?> entities=(List<?>)field(world.getClass(),List.class,"loadedEntityList","f","f_97717459").get(world);
        double[] result=new double[2+128*5]; result[0]=viewport[2];result[1]=viewport[3];int count=0;
        for(int i=0;i<Math.min(entities.size(),16384)&&count<128;i++) {
            Object mob=entities.get(i);
            if(!living.isInstance(mob)||!Boolean.TRUE.equals(alive.invoke(mob)))continue;
            double dx=px.getDouble(mob)-x,dy=py.getDouble(mob)-y,dz=pz.getDouble(mob)-z;
            double distance=Math.sqrt(dx*dx+dy*dy+dz*dz);
            if(!Double.isFinite(distance)||distance>radius)continue;
            Object bound=bounds.invoke(mob); double[] box=new double[6];
            boolean valid=true;
            for(int j=0;j<6;j++){box[j]=coordinates[j].getDouble(bound)-(j%3==0?cx:j%3==1?cy:cz);valid&=Double.isFinite(box[j]);}
            if(!valid)continue;
            double[] screen=project(box,model,projection,viewport);if(screen==null)continue;
            for(int j=0;j<4;j++)result[2+count*5+j]=screen[j];result[2+count*5+4]=distance;count++;
        }
        return Arrays.copyOf(result,2+count*5);
    }
}
