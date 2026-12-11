package catfood.runtime.v32;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Copies the existing client aggregate in one client task, including at menus. */
public final class ClientSnapshotQuery implements Callable<int[]> {
    private static Class<?> mapped;
    private static Field width,height,focus,screen;
    private static Method fps,paused,singleplayer,fullscreen;
    private final Object client;
    public ClientSnapshotQuery(Object client){this.client=client;}
    private static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(mapped!=null)return;
        Class<?> root=null;
        for(String name:new String[]{"net.minecraft.client.Minecraft","ave"})try{root=Class.forName(name,false,loader);break;}catch(ClassNotFoundException ignored){}
        if(root==null)throw new ClassNotFoundException("Minecraft");
        Field w=field(root,"displayWidth","d","f_31800787"),h=field(root,"displayHeight","e","f_74192110");
        Field f=field(root,"inGameHasFocus","w","f_92501186"),s=field(root,"currentScreen","m","f_70816363");
        Method rate=method(root,"getDebugFPS","ai","m_10005242"),pause=method(root,"isGamePaused","V","m_67869219");
        Method single=method(root,"isSingleplayer","F","m_10057689"),full=method(root,"isFullScreen","K","m_57789599");
        width=w;height=h;focus=f;screen=s;fps=rate;paused=pause;singleplayer=single;fullscreen=full;mapped=root;
    }
    public int[] call() throws Exception {
        prepare(client.getClass().getClassLoader());
        return new int[]{((Number)fps.invoke(null)).intValue(),width.getInt(client),height.getInt(client),
            (Boolean)fullscreen.invoke(client)?1:0,(Boolean)paused.invoke(client)?1:0,(Boolean)singleplayer.invoke(client)?1:0,
            focus.getBoolean(client)?1:0,screen.get(client)!=null?1:0};
    }
}
