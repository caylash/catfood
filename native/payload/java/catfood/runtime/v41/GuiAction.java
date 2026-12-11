package catfood.runtime.v41;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Dispatches one complete GUI click without moving the operating-system pointer. */
public final class GuiAction implements Callable<Boolean> {
    private static Field current,width,height;
    private static Method pressed,released;
    private final Object client,screen;
    private final int x,y,button,expectedWidth,expectedHeight;
    public GuiAction(Object client,int x,int y,int button) throws Exception {
        prepare(client.getClass().getClassLoader());
        this.client=client;this.x=x;this.y=y;this.button=button;screen=current.get(client);
        expectedWidth=screen==null?0:width.getInt(screen);expectedHeight=screen==null?0:height.getInt(screen);
        if(expectedWidth<0||expectedWidth>32768||expectedHeight<0||expectedHeight>32768)throw new IllegalStateException("Invalid GUI dimensions");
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
        for(String name:names)try{Method m=owner.getDeclaredMethod(name,int.class,int.class,int.class);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(current!=null)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave");
        Class<?> gui=type(loader,"net.minecraft.client.gui.GuiScreen","axu","net.minecraft.unmapped.C_85740840");
        Field c=field(game,"currentScreen","m","f_70816363"),w=field(gui,"width","l","f_05230747"),h=field(gui,"height","m","f_07021018");
        Method down=method(gui,"mouseClicked","a","m_23755539"),up=method(gui,"mouseReleased","b","m_47537840");
        width=w;height=h;pressed=down;released=up;current=c;
    }
    public Boolean call() throws Exception {
        if(current.get(client)!=screen||screen!=null&&(width.getInt(screen)!=expectedWidth||height.getInt(screen)!=expectedHeight))throw new IllegalStateException("Minecraft GUI changed before the click ran");
        if(screen==null||x<0||y<0||x>=expectedWidth||y>=expectedHeight)return Boolean.FALSE;
        Exception failure=null;
        try{pressed.invoke(screen,x,y,button);}
        catch(Exception error){failure=error;throw error;}
        finally{
            if(current.get(client)==screen)try{released.invoke(screen,x,y,button);}
            catch(Exception error){if(failure!=null)failure.addSuppressed(error);else throw error;}
        }
        return Boolean.TRUE;
    }
}
