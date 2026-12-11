package catfood.runtime.v33;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Sets the local view on the client thread without retaining a player between calls. */
public final class RotationAction implements Callable<Boolean> {
    private static Class<?> mapped;
    private static Field currentYaw,currentPitch,previousYaw,previousPitch;
    private static Method rotation;
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final float yaw,pitch;
    public RotationAction(Object client,Field playerField,Object player,Field worldField,Object world,float yaw,float pitch) throws Exception {
        if(!Float.isFinite(yaw)||!Float.isFinite(pitch)||yaw<-180||yaw>=180||pitch<-90||pitch>90)throw new IllegalArgumentException("Invalid view angles");
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.yaw=yaw;this.pitch=pitch;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(mapped!=null)return;
        Class<?> root=null;
        for(String name:new String[]{"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"})try{root=Class.forName(name,false,loader);break;}catch(ClassNotFoundException ignored){}
        if(root==null)throw new ClassNotFoundException("Entity");
        Method setter=null;
        for(String name:new String[]{"setRotation","b","m_35311407"})try{setter=root.getDeclaredMethod(name,float.class,float.class);setter.setAccessible(true);break;}catch(NoSuchMethodException ignored){}
        if(setter==null)throw new NoSuchMethodException("setRotation");
        Field cy=field(root,"rotationYaw","y","f_80130373"),cp=field(root,"rotationPitch","z","f_03549461");
        Field y=field(root,"prevRotationYaw","A","f_74900774"),p=field(root,"prevRotationPitch","B","f_45219594");
        rotation=setter;currentYaw=cy;currentPitch=cp;previousYaw=y;previousPitch=p;mapped=root;
    }
    public Boolean call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before setting rotation");
        prepare(player.getClass().getClassLoader());
        rotation.invoke(player,yaw,pitch);
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed while setting rotation");
        float y=currentYaw.getFloat(player),p=currentPitch.getFloat(player);
        if(!Float.isFinite(y)||!Float.isFinite(p))throw new IllegalStateException("Minecraft returned invalid view angles");
        previousYaw.setFloat(player,y);previousPitch.setFloat(player,p);
        return Boolean.TRUE;
    }
}
