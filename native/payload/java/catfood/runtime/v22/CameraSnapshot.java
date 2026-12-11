package catfood.runtime.v22;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.FloatBuffer;
import java.nio.IntBuffer;

/** Shared last-render camera snapshot; caches members without retaining a game instance. */
public final class CameraSnapshot {
    private static Class<?> owner;
    private static Field model,projection,viewport,x,y,z;
    private static Method manager;
    private static Class<?> type(ClassLoader loader,String... names) throws ClassNotFoundException {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> type,String... names) throws Exception {
        for(String name:names)try{Field f=type.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static synchronized void prepare(Class<?> client) throws Exception {
        if(owner==client)return;
        ClassLoader loader=client.getClassLoader();
        Class<?> info=type(loader,"net.minecraft.client.renderer.ActiveRenderInfo","auz","net.minecraft.unmapped.C_93577926");
        Class<?> renderer=type(loader,"net.minecraft.client.renderer.entity.RenderManager","biu","net.minecraft.unmapped.C_32232284");
        Method next=null;for(String name:new String[]{"getRenderManager","af","m_64046137"})try{next=client.getMethod(name);break;}catch(NoSuchMethodException ignored){}
        if(next==null)throw new NoSuchMethodException("Minecraft.getRenderManager");next.setAccessible(true);
        Field nextModel=field(info,"MODELVIEW","b","f_67310505"),nextProjection=field(info,"PROJECTION","c","f_04121695"),nextViewport=field(info,"VIEWPORT","a","f_19076117");
        Field nextX=field(renderer,"renderPosX","o","f_68565178"),nextY=field(renderer,"renderPosY","p","f_74828668"),nextZ=field(renderer,"renderPosZ","q","f_85791452");
        model=nextModel;projection=nextProjection;viewport=nextViewport;x=nextX;y=nextY;z=nextZ;manager=next;owner=client;
    }
    public static double[] read(Object client) throws Exception {
        prepare(client.getClass());
        FloatBuffer modelBuffer=(FloatBuffer)model.get(null),projectionBuffer=(FloatBuffer)projection.get(null);
        IntBuffer viewportBuffer=(IntBuffer)viewport.get(null);
        if(modelBuffer==null||projectionBuffer==null||viewportBuffer==null||modelBuffer.limit()<16||projectionBuffer.limit()<16||viewportBuffer.limit()<4)return null;
        double[] m=new double[16],p=new double[16];int[] v=new int[4];
        for(int i=0;i<16;i++){m[i]=modelBuffer.get(i);p[i]=projectionBuffer.get(i);if(!Double.isFinite(m[i])||!Double.isFinite(p[i]))throw new IllegalStateException("Non-finite camera matrix");}
        for(int i=0;i<4;i++)v[i]=viewportBuffer.get(i);
        if(v[0]!=0||v[1]!=0||v[2]<=0||v[3]<=0||v[2]>32768||v[3]>32768)return null;
        Object renderer=manager.invoke(client);if(renderer==null)throw new IllegalStateException("Render manager is unavailable");
        double[] result=new double[21];result[0]=v[2];result[1]=v[3];result[2]=x.getDouble(renderer);result[3]=y.getDouble(renderer);result[4]=z.getDouble(renderer);
        for(int i=2;i<5;i++)if(!Double.isFinite(result[i]))throw new IllegalStateException("Non-finite camera position");
        System.arraycopy(Projection.combined(m,p),0,result,5,16);return result;
    }
}
