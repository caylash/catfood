package catfood.runtime.v52;

import java.lang.reflect.*;
import java.util.concurrent.Callable;

/** Uses the world's block collision ray tracer and copies the first hit on the client thread. */
public final class RaycastQuery implements Callable<Object[]> {
    private final Object client;
    private final double[] points;
    private final boolean liquid,ignoreNoCollision;
    public RaycastQuery(Object client,double[] points,boolean liquid,boolean ignoreNoCollision){this.client=client;this.points=points.clone();this.liquid=liquid;this.ignoreNoCollision=ignoreNoCollision;}
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args)throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static Field playerField,worldField,kind,side,vector;
    private static Field[] vectorFields;
    private static Constructor<?> vec,pos;
    private static Method loaded,ray,position,x,y,z;
    private static boolean prepared;
    private static synchronized void context(ClassLoader loader)throws Exception {
        if(playerField!=null)return;
        Field p=field(type(loader,"net.minecraft.client.Minecraft","ave"),"thePlayer","h","f_28396371");
        worldField=field(type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"worldObj","o","f_94306729");playerField=p;
    }
    private static synchronized void prepare(ClassLoader loader)throws Exception {
        if(prepared)return;
        Class<?> world=type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439"),v=type(loader,"net.minecraft.util.Vec3","aui","net.minecraft.unmapped.C_94584382"),p=type(loader,"net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356"),hit=type(loader,"net.minecraft.util.MovingObjectPosition","auh","net.minecraft.unmapped.C_24654288");
        vec=v.getConstructor(double.class,double.class,double.class);pos=p.getConstructor(int.class,int.class,int.class);
        loaded=method(world,"isAreaLoaded","a","m_50152735",p,p,boolean.class);ray=method(world,"rayTraceBlocks","a","m_39818017",v,v,boolean.class,boolean.class,boolean.class);
        kind=field(hit,"typeOfHit","a","f_92820457");side=field(hit,"sideHit","b","f_72698539");vector=field(hit,"hitVec","c","f_94083482");
        vectorFields=new Field[]{field(v,"xCoord","a","f_96140729"),field(v,"yCoord","b","f_95060918"),field(v,"zCoord","c","f_88390642")};
        position=method(hit,"getBlockPos","a","m_76126067");x=method(p,"getX","n","m_32364273");y=method(p,"getY","o","m_62825721");z=method(p,"getZ","p","m_23514936");prepared=true;
    }
    private void check(Object player,Object world)throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft context changed during the raycast");
    }
    public Object[] call()throws Exception {
        if(points.length!=6)throw new IllegalStateException("Invalid raycast points");
        for(double n:points)if(!Double.isFinite(n)||Math.abs(n)>30000000)throw new IllegalStateException("Invalid raycast coordinate");
        double[] delta={points[3]-points[0],points[4]-points[1],points[5]-points[2]};double length2=0;for(double d:delta)length2+=d*d;
        // 96 blocks keeps every direction below vanilla's 200 voxel-step limit.
        if(length2<=0||length2>96*96+1e-8)throw new IllegalStateException("Raycast length must be greater than zero and at most 96 blocks");
        ClassLoader loader=client.getClass().getClassLoader();context(loader);Object player=playerField.get(client);if(player==null)return new Object[]{"no_world"};Object world=worldField.get(player);if(world==null)return new Object[]{"no_world"};prepare(loader);
        // Include a one-block margin for vanilla collision shapes that inspect adjacent blocks.
        Object low=pos.newInstance((int)Math.floor(Math.min(points[0],points[3]))-1,0,(int)Math.floor(Math.min(points[2],points[5]))-1),high=pos.newInstance((int)Math.floor(Math.max(points[0],points[3]))+1,255,(int)Math.floor(Math.max(points[2],points[5]))+1);
        boolean available=Boolean.TRUE.equals(loaded.invoke(world,low,high,false));check(player,world);if(!available)return new Object[]{"unloaded"};
        Object start=vec.newInstance(points[0],points[1],points[2]),end=vec.newInstance(points[3],points[4],points[5]);
        Object hit=ray.invoke(world,start,end,liquid,ignoreNoCollision,false);check(player,world);if(hit==null)return new Object[]{"miss"};
        Object hitKind=kind.get(hit);if(!(hitKind instanceof Enum))throw new IllegalStateException("Invalid raycast hit type");String name=((Enum<?>)hitKind).name();
        if(name.equals("MISS"))return new Object[]{"miss"};if(!name.equals("BLOCK"))throw new IllegalStateException("Unexpected raycast hit type");
        Object at=position.invoke(hit),face=side.get(hit),v=vector.get(hit);if(at==null||!(face instanceof Enum)||v==null)throw new IllegalStateException("Missing raycast hit fields");
        String faceName=((Enum<?>)face).name().toLowerCase(java.util.Locale.ROOT);if(!java.util.Arrays.asList("down","up","north","south","west","east").contains(faceName))throw new IllegalStateException("Invalid raycast face");
        int[] block={((Number)x.invoke(at)).intValue(),((Number)y.invoke(at)).intValue(),((Number)z.invoke(at)).intValue()};for(int n:block)if(Math.abs((long)n)>30000000)throw new IllegalStateException("Invalid raycast block position");
        double[] point=new double[4];double distance2=0,dot=0;for(int i=0;i<3;i++){point[i]=vectorFields[i].getDouble(v);if(!Double.isFinite(point[i])||Math.abs(point[i])>30000000)throw new IllegalStateException("Invalid raycast hit vector");double d=point[i]-points[i];distance2+=d*d;dot+=d*delta[i];}
        double t=dot/length2,error2=0;for(int i=0;i<3;i++){double d=point[i]-(points[i]+t*delta[i]);error2+=d*d;}
        if(t<-.0000001||t>1.0000001||error2>1e-10)throw new IllegalStateException("Raycast hit is outside the segment");point[3]=Math.sqrt(distance2);
        check(player,world);return new Object[]{"hit",block,point,faceName};
    }
}
