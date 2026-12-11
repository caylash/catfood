package catfood.runtime.v34;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Callable;

/** Copies potion effects while the client thread owns the active-effect collection. */
public final class EffectsQuery implements Callable<Object[]> {
    private static final Map<Class<?>,Method> playerMethods=new HashMap<>();
    private static final Map<Class<?>,Method[]> effectMethods=new HashMap<>();
    private final Object client,player,world;
    private final Field playerField,worldField;
    public EffectsQuery(Object client,Field playerField,Object player,Field worldField,Object world) {
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one) throws Exception {
        for(String name:new String[]{named,vanilla,one}) {
            try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        }
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private static synchronized Method playerMethod(Class<?> type) throws Exception {
        Method cached=playerMethods.get(type);
        if(cached==null){cached=method(type,"getActivePotionEffects","bl","m_90679760");playerMethods.put(type,cached);}
        return cached;
    }
    private static synchronized Method[] effectMethods(Class<?> type) throws Exception {
        Method[] cached=effectMethods.get(type);
        if(cached==null){
            cached=new Method[]{method(type,"getPotionID","a","m_18765928"),method(type,"getAmplifier","c","m_93377630"),method(type,"getDuration","b","m_58936292"),method(type,"getIsAmbient","e","m_46679593"),method(type,"getIsShowParticles","f","m_34581505"),method(type,"getEffectName","g","m_09573093")};
            effectMethods.put(type,cached);
        }
        return cached;
    }
    public Object[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the effects query ran");
        Collection<?> effects=(Collection<?>)playerMethod(player.getClass()).invoke(player);
        if(effects==null||effects.size()>256)throw new IllegalStateException("Invalid active-effect collection");
        Object[] result=new Object[256];int[] ids=new int[256];int count=0;
        for(Object effect:effects) {
            if(effect==null||count==256)throw new IllegalStateException("Invalid active-effect entry count");
            Method[] read=effectMethods(effect.getClass());
            int id=((Number)read[0].invoke(effect)).intValue();
            int amplifier=((Number)read[1].invoke(effect)).intValue();
            int duration=((Number)read[2].invoke(effect)).intValue();
            boolean ambient=(Boolean)read[3].invoke(effect);
            boolean particles=(Boolean)read[4].invoke(effect);
            String name=(String)read[5].invoke(effect);
            if(id<0||amplifier<0||duration<0||name==null)throw new IllegalStateException("Invalid active-effect fields");
            int at=count;while(at>0&&ids[at-1]>id)at--;
            if(at>0&&ids[at-1]==id)throw new IllegalStateException("Duplicate active-effect ID");
            for(int i=count;i>at;i--){result[i]=result[i-1];ids[i]=ids[i-1];}
            ids[at]=id;result[at]=new Object[]{name,new int[]{id,amplifier,duration,ambient?1:0,particles?1:0}};count++;
        }
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed during the effects query");
        return Arrays.copyOf(result,count);
    }
}
