package catfood.runtime.v46;

import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.*;

/** All binding mutations run on the client thread; the Java watchdog owns no DLL callbacks. */
public final class InputBridge implements Callable<Object>,Runnable,ThreadFactory {
    private static final Set<InputBridge> owners=Collections.newSetFromMap(new IdentityHashMap<InputBridge,Boolean>());
    private static ScheduledThreadPoolExecutor executor;
    private final InputBridge root;
    private final Object client;
    private final int action,code;
    private final boolean down;
    private final Map<Integer,Object> held=new LinkedHashMap<Integer,Object>();
    private volatile boolean closed;
    private volatile long renewed=System.nanoTime();
    private volatile Future<?> pending;
    private ScheduledFuture<?> watchdog;
    private Object player,world;
    private Field focus,screen,playerField,worldField,pressed,width,height,hash;
    private Method keyCode,lookup,tick,schedule,keyboard,mouse,active;
    private Class<?> game,binding;
    public InputBridge(Object client){root=this;this.client=client;action=code=0;down=false;}
    public InputBridge(InputBridge root,int action,int code,boolean down){this.root=root;client=root.client;this.action=action;this.code=code;this.down=down;}
    private Class<?> type(String... names) throws Exception {
        for(String name:names)try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(owner.getName()+"."+names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private void prepare() throws Exception {
        if(root.game!=null)return;
        Class<?> game=type("net.minecraft.client.Minecraft","ave");
        root.focus=field(game,"inGameHasFocus","w","f_92501186");root.screen=field(game,"currentScreen","m","f_70816363");
        root.playerField=field(game,"thePlayer","h","f_28396371");root.width=field(game,"displayWidth","d","f_31800787");root.height=field(game,"displayHeight","e","f_74192110");
        root.worldField=field(type("net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"worldObj","o","f_94306729");
        root.schedule=method(game,"addScheduledTask","a","m_34545824",Callable.class);root.game=game;
    }
    private void prepareBindings() throws Exception {
        if(root.binding!=null)return;
        Class<?> binding=type("net.minecraft.client.settings.KeyBinding","avb","net.minecraft.unmapped.C_23708450");
        root.hash=field(binding,"hash","b","f_01666888");root.pressed=field(binding,"pressed","h","f_12238520");
        root.keyCode=method(binding,"getKeyCode","i","m_31350030");root.tick=method(binding,"onTick","a","m_48437315",int.class);
        root.lookup=method(type("net.minecraft.util.IntHashMap","nm","net.minecraft.unmapped.C_31402669"),"lookup","a","m_27254692",int.class);
        root.keyboard=type("org.lwjgl.input.Keyboard").getMethod("isKeyDown",int.class);root.mouse=type("org.lwjgl.input.Mouse").getMethod("isButtonDown",int.class);
        root.active=type("org.lwjgl.opengl.Display").getMethod("isActive");root.binding=binding;
    }
    private boolean valid() throws Exception {
        Object player=root.playerField.get(client),world=player==null?null:root.worldField.get(player);
        return player!=null&&world!=null&&root.focus.getBoolean(client)&&root.screen.get(client)==null&&(Boolean)root.active.invoke(null)&&(root.player==null||root.player==player&&root.world==world);
    }
    private boolean physical(Object binding){
        try{int code=((Number)root.keyCode.invoke(binding)).intValue();return code>0&&code<256?(Boolean)root.keyboard.invoke(null,code):code>=-100&&code<=-85&&(Boolean)root.mouse.invoke(null,code+100);}catch(Exception ignored){return false;}
    }
    private boolean otherOwner(Object binding){for(InputBridge owner:owners)if(owner!=root)for(Object value:owner.held.values())if(value==binding)return true;return false;}
    private void idle(){
        if(!root.held.isEmpty())return;root.player=root.world=null;owners.remove(root);
        if(root.watchdog!=null){root.watchdog.cancel(false);root.watchdog=null;}
        synchronized(InputBridge.class){if(owners.isEmpty()&&executor!=null){executor.shutdown();executor=null;}}
    }
    private int release() throws Exception {
        int count=root.held.size();Exception failure=null;
        for(Object binding:root.held.values())try{root.pressed.setBoolean(binding,otherOwner(binding)||physical(binding));}catch(Exception error){failure=error;}
        root.held.clear();idle();if(failure!=null)throw failure;return count;
    }
    private void watch(){
        owners.add(root);
        if(root.watchdog==null)synchronized(InputBridge.class){
            if(executor==null){executor=new ScheduledThreadPoolExecutor(1,root);executor.setRemoveOnCancelPolicy(true);}
            root.watchdog=executor.scheduleWithFixedDelay(root,50,50,TimeUnit.MILLISECONDS);
        }
    }
    public Thread newThread(Runnable runnable){Thread thread=new Thread(runnable,"Catfood input watchdog");thread.setDaemon(true);return thread;}
    public void run(){
        try{Future<?> current=root.pending;if(current==null||current.isDone())root.pending=(Future<?>)root.schedule.invoke(client,new InputBridge(root,5,0,false));}catch(Exception ignored){}
    }
    public Object call() throws Exception {
        prepare();
        if(action==0){
            int width=root.width.getInt(client),height=root.height.getInt(client);if(width<=0||height<=0||width>32768||height>32768)throw new IllegalStateException("Cursor display dimensions unavailable");
            Class<?> mouse=type("org.lwjgl.input.Mouse");int x=((Number)mouse.getMethod("getX").invoke(null)).intValue(),y=((Number)mouse.getMethod("getY").invoke(null)).intValue();
            Class<?> scaled=type("net.minecraft.client.gui.ScaledResolution","avr","net.minecraft.unmapped.C_43718703");Object resolution=scaled.getConstructor(root.game).newInstance(client);
            int w=((Number)method(scaled,"getScaledWidth","a","m_39119333").invoke(resolution)).intValue(),h=((Number)method(scaled,"getScaledHeight","b","m_16103615").invoke(resolution)).intValue();
            if(w<=0||h<=0||w>32768||h>32768)throw new IllegalStateException("Cursor GUI dimensions unavailable");
            return new int[]{x,height-y-1,(int)((long)x*w/width),h-(int)((long)y*h/height)-1,width,height,w,h};
        }
        if(action==6)return Integer.valueOf(release());
        if(root.closed){release();throw new IllegalStateException("Input API closed");}
        prepareBindings();
        if(action==5||action==4){
            try{
                if(!valid()||System.nanoTime()-root.renewed>2000000000L)release();
                else for(Map.Entry<Integer,Object> entry:root.held.entrySet()){
                    Object binding=entry.getValue();
                    int code=((Number)root.keyCode.invoke(binding)).intValue();
                    if(entry.getKey().intValue()!=code||root.lookup.invoke(root.hash.get(null),code)!=binding){release();break;}
                    root.pressed.setBoolean(binding,true);
                }
            }catch(Exception error){release();throw error;}
            if(action==4)root.renewed=System.nanoTime();return Integer.valueOf(root.held.size());
        }
        if(action!=1)throw new IllegalArgumentException("Unknown input operation");
        if(!down){Object binding=root.held.remove(code);if(binding==null)return Boolean.FALSE;root.pressed.setBoolean(binding,otherOwner(binding)||physical(binding));idle();return Boolean.TRUE;}
        if(!valid()){release();return Boolean.FALSE;}
        Object binding=root.lookup.invoke(root.hash.get(null),code);if(binding==null)throw new IllegalArgumentException("Key has no active Minecraft binding");
        if(root.held.get(code)==binding){root.renewed=System.nanoTime();return Boolean.TRUE;}
        if(root.held.size()>=16)throw new IllegalStateException("Input hold limit reached (16)");
        root.player=root.playerField.get(client);root.world=root.worldField.get(root.player);root.renewed=System.nanoTime();
        boolean already=root.pressed.getBoolean(binding);Object previous=root.held.put(code,binding);
        if(previous!=null&&previous!=binding)root.pressed.setBoolean(previous,otherOwner(previous)||physical(previous));
        watch();
        if(root.closed){release();throw new IllegalStateException("Input API closed");}
        root.pressed.setBoolean(binding,true);if(!already)root.tick.invoke(null,code);return Boolean.TRUE;
    }
    public void close() throws Exception {
        root.closed=true;if(root.schedule!=null)root.schedule.invoke(client,new InputBridge(root,6,0,false));
    }
}
