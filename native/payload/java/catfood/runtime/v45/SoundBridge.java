package catfood.runtime.v45;

import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.util.*;
import java.util.concurrent.Callable;

/** Owns only this script's sound instances, including queued commands after Stop. */
public final class SoundBridge implements Callable<Object>,Runnable {
    private final SoundBridge root;
    private final Object client;
    private final int action,token;
    private final String key;
    private final float volume,pitch;
    private final Map<Integer,Object[]> sounds=new LinkedHashMap<Integer,Object[]>();
    private volatile boolean closed;
    private int serial,burst;
    private long window=System.nanoTime();
    public SoundBridge(Object client){this.root=this;this.client=client;action=token=0;key=null;volume=pitch=0;}
    public SoundBridge(SoundBridge root,int action,int token,String key,float volume,float pitch){this.root=root;this.client=root.client;this.action=action;this.token=token;this.key=key;this.volume=volume;this.pitch=pitch;}
    private Class<?> type(String... names) throws Exception{return RegistryQuery.type(client.getClass().getClassLoader(),names);}
    private Method operation(int action) throws Exception {
        Class<?> handler=type("net.minecraft.client.audio.SoundHandler","bpz","net.minecraft.unmapped.C_95503740");
        Class<?> sound=type("net.minecraft.client.audio.ISound","bpj","net.minecraft.unmapped.C_53396390");
        return action==1?RegistryQuery.method(handler,"playSound","a","m_76360080",sound):action==2?RegistryQuery.method(handler,"stopSound","b","m_46369840",sound):RegistryQuery.method(handler,"isSoundPlaying","c","m_92956382",sound);
    }
    private void sweep() throws Exception {
        Method playing=operation(3);long now=System.nanoTime();
        Iterator<Object[]> iterator=root.sounds.values().iterator();
        while(iterator.hasNext()){
            Object[] entry=iterator.next();
            if(now-((Long)entry[2]).longValue()>=250000000L&&!(Boolean)playing.invoke(entry[0],entry[1])){operation(2).invoke(entry[0],entry[1]);iterator.remove();}
        }
    }
    public Object call() throws Exception {
        synchronized(root){
            if(root.closed)throw new IllegalStateException("Sound API closed");
            sweep();
            if(action==4){int[] ids=new int[root.sounds.size()];int i=0;for(Integer id:root.sounds.keySet())ids[i++]=id.intValue();return ids;}
            if(action==1){
                long now=System.nanoTime();if(now-root.window>=1000000000L){root.window=now;root.burst=0;}
                if(root.burst>=20)throw new IllegalStateException("Sound playback rate exceeds 20 per second");
                if(root.sounds.size()>=32)throw new IllegalStateException("Sound playback limit reached (32)");
                Class<?> location=type("net.minecraft.util.ResourceLocation","jy","net.minecraft.unmapped.C_22168528");
                Object resource=location.getConstructor(String.class).newInstance(key);
                Object handler=RegistryQuery.method(type("net.minecraft.client.Minecraft","ave"),"getSoundHandler","W","m_08508000").invoke(client);
                Class<?> handlerType=type("net.minecraft.client.audio.SoundHandler","bpz","net.minecraft.unmapped.C_95503740");
                if(RegistryQuery.method(handlerType,"getSound","a","m_94760620",location).invoke(handler,resource)==null)throw new IllegalArgumentException("Sound is not registered: "+key);
                Class<?> attenuation=type("net.minecraft.client.audio.ISound$AttenuationType","bpj$a","net.minecraft.unmapped.C_53396390$C_94767121");
                Class<?> record=type("net.minecraft.client.audio.PositionedSoundRecord","bpf","net.minecraft.unmapped.C_70106630");
                Constructor<?> create=record.getDeclaredConstructor(location,float.class,float.class,boolean.class,int.class,attenuation,float.class,float.class,float.class);create.setAccessible(true);
                Object none=RegistryQuery.field(attenuation,"NONE","a","f_76649173").get(null);
                Object sound=create.newInstance(resource,volume,pitch,false,0,none,0f,0f,0f);
                int id=++root.serial;if(id<=0)throw new IllegalStateException("Sound handle IDs exhausted");
                if(root.closed)throw new IllegalStateException("Sound API closed");
                root.burst++;root.sounds.put(id,new Object[]{handler,sound,Long.valueOf(now)});
                try{operation(1).invoke(handler,sound);}catch(Exception error){try{operation(2).invoke(handler,sound);root.sounds.remove(id);}catch(Exception ignored){}throw error;}
                return Integer.valueOf(id);
            }
            Object[] entry=root.sounds.get(token);if(entry==null)return Boolean.FALSE;
            if(action==2){operation(2).invoke(entry[0],entry[1]);root.sounds.remove(token);return Boolean.TRUE;}
            if(action==3){
                // SoundManager may start audio asynchronously; retain ownership during startup.
                return Boolean.valueOf(System.nanoTime()-((Long)entry[2]).longValue()<250000000L||(Boolean)operation(3).invoke(entry[0],entry[1]));
            }
            throw new IllegalArgumentException("Unknown sound operation");
        }
    }
    public void close() throws Exception {
        // Never wait for a mod's stalled audio callback while retiring the Lua run.
        if(root.closed)return;root.closed=true;
        RegistryQuery.method(type("net.minecraft.client.Minecraft","ave"),"addScheduledTask","a","m_78135006",Runnable.class).invoke(client,root);
    }
    public void run(){
        synchronized(root){
            Iterator<Object[]> iterator=root.sounds.values().iterator();
            while(iterator.hasNext()){
                Object[] entry=iterator.next();try{operation(2).invoke(entry[0],entry[1]);}catch(Exception ignored){}
                iterator.remove();
            }
        }
    }
}
