package catfood.runtime.v27;
import catfood.runtime.v25.ItemData;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.UUID;
import java.util.Map;
import java.util.HashMap;
import java.util.concurrent.Callable;

/** Replaces the multi-read player aggregate while keeping its existing Lua fields. */
public final class LocalPlayerQuery implements Callable<Object[]> {
    private static final Map<Class<?>,Map<String,Class<?>>> types=new HashMap<Class<?>,Map<String,Class<?>>>();
    private static final Map<Class<?>,Map<String,Field>> fields=new HashMap<Class<?>,Map<String,Field>>();
    private static final Map<Class<?>,Map<String,Method>> methods=new HashMap<Class<?>,Map<String,Method>>();
    private final Object client,player,world;
    private final Field playerField,worldField;
    public LocalPlayerQuery(Object client,Field playerField,Object player,Field worldField,Object world){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private Class<?> type(String named,String vanilla,String one) throws ClassNotFoundException {
        synchronized(LocalPlayerQuery.class){
            Class<?> owner=client.getClass();Map<String,Class<?>> cache=types.get(owner);
            if(cache==null){cache=new HashMap<String,Class<?>>();types.put(owner,cache);}
            Class<?> cached=cache.get(named);if(cached!=null)return cached;
            for(String name:new String[]{named,vanilla,one})try{Class<?> result=Class.forName(name,false,owner.getClassLoader());cache.put(named,result);return result;}catch(ClassNotFoundException ignored){}
            throw new ClassNotFoundException(named);
        }
    }
    private static synchronized Field field(Class<?> owner,String named,String vanilla,String one) throws Exception {
        Map<String,Field> cache=fields.get(owner);if(cache==null){cache=new HashMap<String,Field>();fields.put(owner,cache);}
        Field cached=cache.get(named);if(cached!=null)return cached;
        for(String name:new String[]{named,vanilla,one})for(Class<?> c=owner;c!=null;c=c.getSuperclass())try{Field f=c.getDeclaredField(name);f.setAccessible(true);cache.put(named,f);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(named);
    }
    private static synchronized Method method(Class<?> owner,String named,String vanilla,String one) throws Exception {
        Map<String,Method> cache=methods.get(owner);if(cache==null){cache=new HashMap<String,Method>();methods.put(owner,cache);}
        Method cached=cache.get(named);if(cached!=null)return cached;
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name);m.setAccessible(true);cache.put(named,m);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static Object read(Class<?> owner,Object target,String named,String vanilla,String one) throws Exception {return method(owner,named,vanilla,one).invoke(target);}
    private static double number(Class<?> owner,Object target,String named,String vanilla,String one) throws Exception {return ((Number)read(owner,target,named,vanilla,one)).doubleValue();}
    private static double scalar(Class<?> owner,Object target,String named,String vanilla,String one) throws Exception {return ((Number)field(owner,named,vanilla,one).get(target)).doubleValue();}
    private static boolean flag(Class<?> owner,Object target,String named,String vanilla,String one) throws Exception {return (Boolean)read(owner,target,named,vanilla,one);}
    public Object[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the player snapshot ran");
        Class<?> entity=type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651");
        Class<?> actor=type("net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800");
        Class<?> foodType=type("net.minecraft.util.FoodStats","xg","net.minecraft.unmapped.C_21828899");
        Class<?> inventoryType=type("net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771");
        Class<?> capabilitiesType=type("net.minecraft.entity.player.PlayerCapabilities","wl","net.minecraft.unmapped.C_81721916");
        Object food=read(actor,player,"getFoodStats","cl","m_78327552");
        Object inventory=field(actor,"inventory","bi","f_29439708").get(player),capabilities=field(actor,"capabilities","bA","f_77844715").get(player);
        if(food==null||inventory==null||capabilities==null)throw new IllegalStateException("Player snapshot state is unavailable");
        String name=(String)read(actor,player,"getName","e_","m_98997855");
        UUID uuid=(UUID)read(actor,player,"getUniqueID","aK","m_90846921");
        if(name==null||uuid==null)throw new IllegalStateException("Player snapshot identity is unavailable");
        double[] values={
            scalar(entity,player,"posX","s","f_78826675"),scalar(entity,player,"posY","t","f_31030949"),scalar(entity,player,"posZ","u","f_97691941"),
            scalar(entity,player,"rotationYaw","y","f_80130373"),scalar(entity,player,"rotationPitch","z","f_03549461"),
            scalar(entity,player,"motionX","v","f_24826402"),scalar(entity,player,"motionY","w","f_35148123"),scalar(entity,player,"motionZ","x","f_21201587"),
            number(actor,player,"getHealth","bn","m_09697920"),number(actor,player,"getMaxHealth","bu","m_42484344"),number(actor,player,"getEyeHeight","aS","m_75246573"),
            number(foodType,food,"getFoodLevel","a","m_29515665"),number(foodType,food,"getSaturationLevel","e","m_46919241"),
            scalar(inventoryType,inventory,"currentItem","c","f_13682807"),scalar(entity,player,"dimension","am","f_11819711"),number(actor,player,"getTotalArmorValue","br","m_75145386"),
            scalar(actor,player,"experienceLevel","bB","f_48390255"),scalar(actor,player,"experienceTotal","bC","f_53417378"),scalar(actor,player,"experience","bD","f_61630801"),
            scalar(entity,player,"ticksExisted","W","f_41909716"),scalar(actor,player,"hurtTime","au","f_51635995"),scalar(entity,player,"fallDistance","O","f_80036488"),number(actor,player,"getAir","az","m_57296419"),
            number(actor,player,"getAbsorptionAmount","bN","m_25185826"),number(actor,player,"getItemInUseDuration","bT","m_42839784"),number(actor,player,"getItemInUseCount","bR","m_91163182")
        };
        for(double value:values)if(!Double.isFinite(value))throw new IllegalStateException("Non-finite player snapshot field");
        if(values[13]<0||values[13]>8)throw new IllegalStateException("Invalid selected player snapshot slot");
        boolean[] flags={
            field(entity,"onGround","C","f_47825615").getBoolean(player),flag(actor,player,"isSprinting","aw","m_27780286"),flag(actor,player,"isSneaking","av","m_40164672"),
            flag(actor,player,"isEntityAlive","ai","m_48190713"),flag(actor,player,"isInWater","V","m_26067036"),flag(actor,player,"isInLava","ab","m_16897760"),flag(actor,player,"isBurning","at","m_52552341"),
            field(capabilitiesType,"isCreativeMode","d","f_63336874").getBoolean(capabilities),field(capabilitiesType,"isFlying","b","f_86452611").getBoolean(capabilities),field(capabilitiesType,"allowFlying","c","f_77637162").getBoolean(capabilities),
            flag(actor,player,"isUsingItem","bS","m_14571956"),flag(actor,player,"isPlayerSleeping","bJ","m_18110524")
        };
        Object item=read(actor,player,"getHeldItem","bA","m_68650840");
        return new Object[]{name,uuid.toString(),values,flags,ItemData.read(item)};
    }
}
