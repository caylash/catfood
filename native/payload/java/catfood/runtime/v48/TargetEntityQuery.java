package catfood.runtime.v48;
import catfood.runtime.v26.EntityTypes;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies the current entity hit using cached canonical members and end guards. */
public final class TargetEntityQuery implements Callable<Object[]> {
    private static Field target,kind,entityHit,vector;
    private static Field[] vectorFields;
    private static Field[] coordinates,boxFields;
    private static Method alive,bounds,id,name;
    private final Object client,player,world;
    private final Field playerField,worldField;
    public TargetEntityQuery(Object client,Field playerField,Object player,Field worldField,Object world){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Class<?> type(ClassLoader loader,String... names) throws ClassNotFoundException {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private static synchronized void prepare(ClassLoader loader,Class<?> game) throws Exception {
        if(target!=null)return;
        Class<?> hit=type(loader,"net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288");
        Class<?> entity=type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> box=type(loader,"net.minecraft.util.AxisAlignedBB","aug","net.minecraft.unmapped.C_82690114");
        Field nextTarget=field(game,"objectMouseOver","s","f_81460813"),nextKind=field(hit,"typeOfHit","a","f_92820457"),nextEntity=field(hit,"entityHit","d","f_38514196");
        Field[] nextCoordinates={field(entity,"posX","s","f_78826675"),field(entity,"posY","t","f_31030949"),field(entity,"posZ","u","f_97691941")};
        Field[] nextBox={field(box,"minX","a","f_87518512"),field(box,"minY","b","f_80314167"),field(box,"minZ","c","f_85940458"),field(box,"maxX","d","f_89130367"),field(box,"maxY","e","f_98553650"),field(box,"maxZ","f","f_24562106")};
        Method nextAlive=method(entity,"isEntityAlive","ai","m_48190713"),nextBounds=method(entity,"getEntityBoundingBox","aR","m_41837471"),nextId=method(entity,"getEntityId","F","m_27036738"),nextName=method(entity,"getName","e_","m_98997855");
        Class<?> vec=type(loader,"net.minecraft.util.Vec3","aui","net.minecraft.unmapped.C_94584382");
        vector=field(hit,"hitVec","c","f_94083482");vectorFields=new Field[]{field(vec,"xCoord","a","f_96140729"),field(vec,"yCoord","b","f_95060918"),field(vec,"zCoord","c","f_88390642")};
        kind=nextKind;entityHit=nextEntity;coordinates=nextCoordinates;boxFields=nextBox;alive=nextAlive;bounds=nextBounds;id=nextId;name=nextName;target=nextTarget;
    }
    private void checkContext() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed during the entity target query");
    }
    private void checkHit(Object hit,Object entity,Object expectedKind) throws Exception {
        checkContext();
        if(target.get(client)!=hit||entityHit.get(hit)!=entity||kind.get(hit)!=expectedKind)throw new IllegalStateException("Minecraft entity target changed during the query");
    }
    private void checkEntityWorld(Object entity) throws Exception {
        if(worldField.get(entity)!=world)throw new IllegalStateException("Minecraft target entity world changed during the query");
    }
    public Object[] call() throws Exception {
        checkContext();prepare(client.getClass().getClassLoader(),playerField.getDeclaringClass());
        Object hit=target.get(client);if(hit==null)return null;
        Object hitKind=kind.get(hit);
        if(!(hitKind instanceof Enum))throw new IllegalStateException("Missing entity target hit type");
        if(!"ENTITY".equals(((Enum<?>)hitKind).name()))return null;
        Object entity=entityHit.get(hit);if(entity==null)return null;
        if(worldField.get(entity)!=world){checkHit(hit,entity,hitKind);return null;}
        boolean living=Boolean.TRUE.equals(alive.invoke(entity));
        checkHit(hit,entity,hitKind);checkEntityWorld(entity);
        if(!living)return null;
        double[] at=new double[3],origin=new double[3];
        for(int i=0;i<3;i++){at[i]=coordinates[i].getDouble(entity);origin[i]=coordinates[i].getDouble(player);}
        double dx=at[0]-origin[0],dy=at[1]-origin[1],dz=at[2]-origin[2];
        Object box=bounds.invoke(entity);
        if(box==null)throw new IllegalStateException("Missing entity target bounds");
        double[] data=new double[14];data[0]=((Number)id.invoke(entity)).intValue();
        for(int i=0;i<3;i++)data[i+1]=at[i];data[4]=Math.sqrt(dx*dx+dy*dy+dz*dz);
        for(int i=0;i<6;i++)data[i+5]=boxFields[i].getDouble(box);
        for(double value:data)if(!Double.isFinite(value))throw new IllegalStateException("Non-finite entity target field");
        String label=(String)name.invoke(entity);
        if(label==null)throw new IllegalStateException("Missing entity target name");
        Object[] identity=EntityTypes.entity(entity);
        checkHit(hit,entity,hitKind);checkEntityWorld(entity);
        Object vec=vector.get(hit);if(vec==null)throw new IllegalStateException("Missing entity hit vector");
        for(int i=0;i<3;i++){data[11+i]=vectorFields[i].getDouble(vec);if(!Double.isFinite(data[11+i]))throw new IllegalStateException("Non-finite entity hit vector");}
        return new Object[]{label,data,identity};
    }
}
