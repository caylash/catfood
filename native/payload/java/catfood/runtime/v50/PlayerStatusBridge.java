package catfood.runtime.v50;

import catfood.runtime.v34.EffectsQuery;
import java.lang.ref.WeakReference;
import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.Callable;

/** One script's client-thread status sampler. Only weak player/world identity references persist. */
public final class PlayerStatusBridge implements Callable<Object[]> {
    private final Object client;
    public volatile boolean includeEffects;
    private WeakReference<Object> previousPlayer=new WeakReference<Object>(null),previousWorld=new WeakReference<Object>(null);
    private boolean hadPlayer,hadWorld;
    private long playerToken,worldToken;
    public PlayerStatusBridge(Object client){this.client=client;}
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private static Field playerField,gameWorld,playerWorld,inventory,selected,xp,level,potionMap,potionId;
    private static Method health,food,foodLevel,armor,alive,uuid;
    private static Class<?> potionType;
    private static boolean playerPrepared,effectsPrepared;
    private static synchronized void context(ClassLoader loader)throws Exception {
        if(playerField!=null)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave");
        Field p=field(game,"thePlayer","h","f_28396371"),w=field(game,"theWorld","f","f_26407825"),pw=field(type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"worldObj","o","f_94306729");
        gameWorld=w;playerWorld=pw;playerField=p;
    }
    private static synchronized void preparePlayer(ClassLoader loader)throws Exception {
        if(playerPrepared)return;
        Class<?> actor=type(loader,"net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        health=method(actor,"getHealth","bn","m_09697920");food=method(actor,"getFoodStats","cl","m_78327552");armor=method(actor,"getTotalArmorValue","br","m_75145386");
        alive=method(actor,"isEntityAlive","ai","m_48190713");uuid=method(actor,"getUniqueID","aK","m_90846921");
        inventory=field(actor,"inventory","bi","f_29439708");xp=field(actor,"experience","bD","f_61630801");level=field(actor,"experienceLevel","bB","f_48390255");
        foodLevel=method(type(loader,"net.minecraft.util.FoodStats","xg","net.minecraft.unmapped.C_21828899"),"getFoodLevel","a","m_29515665");
        selected=field(type(loader,"net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771"),"currentItem","c","f_13682807");
        playerPrepared=true;
    }
    private static synchronized void prepareEffects(ClassLoader loader)throws Exception {
        if(effectsPrepared)return;
        potionType=type(loader,"net.minecraft.potion.Potion","pe","net.minecraft.unmapped.C_26934808");
        potionMap=field(potionType,"field_180150_I","I","f_82050280");potionId=field(potionType,"id","H","f_00979005");effectsPrepared=true;
    }
    private static String text(Object value,boolean identifier){
        if(!(value instanceof String))throw new IllegalStateException("Invalid player effect text");String s=(String)value;
        if(s.length()>256||identifier&&(s.indexOf(':')<=0||s.endsWith(":")))throw new IllegalStateException("Invalid player effect identifier or text limit");
        for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c==0||identifier&&Character.isISOControl(c))throw new IllegalStateException("Invalid player effect text");if(Character.isHighSurrogate(c)){if(++i==s.length()||!Character.isLowSurrogate(s.charAt(i)))throw new IllegalStateException("Invalid player effect Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid player effect Unicode");}return s;
    }
    public Object[] call()throws Exception {
        ClassLoader loader=client.getClass().getClassLoader();context(loader);
        Object player=playerField.get(client),world=gameWorld.get(client),attached=player==null?null:playerWorld.get(player),registry=null,bag=null;
        boolean present=player!=null&&world!=null&&attached==world;
        Object[] row=new Object[13];row[0]=Boolean.valueOf(present);row[1]=Boolean.valueOf(world!=null);
        if(present){
            preparePlayer(loader);bag=inventory.get(player);Object foodStats=food.invoke(player);if(bag==null||foodStats==null)throw new IllegalStateException("Player status state unavailable");
            double hp=((Number)health.invoke(player)).doubleValue(),experience=xp.getFloat(player);int slot=selected.getInt(bag);
            if(!Double.isFinite(hp)||!Double.isFinite(experience)||experience<0||experience>1||slot<0||slot>8)throw new IllegalStateException("Invalid player status value");
            Object identity=uuid.invoke(player);if(!(identity instanceof UUID))throw new IllegalStateException("Player status UUID unavailable");
            row[4]=Double.valueOf(hp);row[5]=foodLevel.invoke(foodStats);row[6]=armor.invoke(player);row[7]=Double.valueOf(experience);row[8]=Integer.valueOf(level.getInt(player));row[9]=Integer.valueOf(slot+1);row[10]=alive.invoke(player);row[11]=identity.toString();
            if(includeEffects){
                Object[] effects=new EffectsQuery(client,playerField,player,playerWorld,world).call();HashSet<Integer> active=new HashSet<Integer>();
                for(Object effect:effects){Object[] value=(Object[])effect;text(value[0],false);active.add(Integer.valueOf(((int[])value[1])[0]));}
                HashMap<Integer,String> identifiers=new HashMap<Integer,String>();
                if(!active.isEmpty()){
                    prepareEffects(loader);registry=potionMap.get(null);if(!(registry instanceof Map)||((Map<?,?>)registry).size()>65536)throw new IllegalStateException("Invalid potion registry");int visited=0;
                    for(Map.Entry<?,?> entry:((Map<?,?>)registry).entrySet()){
                        if(++visited>65536||!potionType.isInstance(entry.getValue()))throw new IllegalStateException("Invalid potion registry entry");int id=potionId.getInt(entry.getValue());if(!active.contains(Integer.valueOf(id)))continue;
                        String key=text(entry.getKey()==null?null:entry.getKey().toString(),true),old=identifiers.get(Integer.valueOf(id));if(old==null||key.compareTo(old)<0)identifiers.put(Integer.valueOf(id),key);
                    }
                }
                Object[] copied=new Object[effects.length];for(int i=0;i<effects.length;i++){Object[] value=(Object[])effects[i];copied[i]=new Object[]{value[0],value[1],identifiers.get(Integer.valueOf(((int[])value[1])[0]))};}row[12]=copied;
            }
        }
        if(playerField.get(client)!=player||gameWorld.get(client)!=world||player!=null&&playerWorld.get(player)!=attached||present&&inventory.get(player)!=bag||registry!=null&&potionMap.get(null)!=registry)throw new IllegalStateException("Minecraft player status context changed during the query");
        if(hadPlayer!=(player!=null)||player!=null&&previousPlayer.get()!=player){playerToken++;previousPlayer=new WeakReference<Object>(player);hadPlayer=player!=null;}
        if(hadWorld!=(world!=null)||world!=null&&previousWorld.get()!=world){worldToken++;previousWorld=new WeakReference<Object>(world);hadWorld=world!=null;}
        if(playerToken>9007199254740991L||worldToken>9007199254740991L)throw new IllegalStateException("Player status identity counter exhausted");
        row[2]=Long.valueOf(playerToken);row[3]=Long.valueOf(worldToken);return row;
    }
}
