package catfood.runtime.v42;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;

/** Types into one captured GUI; an optional named-key event follows the text. */
public final class GuiKeyAction implements Callable<int[]> {
    private static Field current,width,height;
    private static Method typed;
    private final Object client,screen;
    private final String text;
    private final int key,expectedWidth,expectedHeight;
    public GuiKeyAction(Object client,String text,int key) throws Exception {
        prepare(client.getClass().getClassLoader());
        this.client=client;this.text=text;this.key=key;screen=current.get(client);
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
    private static synchronized void prepare(ClassLoader loader) throws Exception {
        if(current!=null)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave");
        Class<?> gui=type(loader,"net.minecraft.client.gui.GuiScreen","axu","net.minecraft.unmapped.C_85740840");
        Field c=field(game,"currentScreen","m","f_70816363"),w=field(gui,"width","l","f_05230747"),h=field(gui,"height","m","f_07021018");
        Method input=null;
        for(String name:new String[]{"keyTyped","a","m_29116903"})try{input=gui.getDeclaredMethod(name,char.class,int.class);input.setAccessible(true);break;}catch(NoSuchMethodException ignored){}
        if(input==null)throw new NoSuchMethodException("keyTyped");
        width=w;height=h;typed=input;current=c;
    }
    private void check(int count) throws Exception {
        if(current.get(client)!=screen||screen!=null&&(width.getInt(screen)!=expectedWidth||height.getInt(screen)!=expectedHeight))throw new IllegalStateException("Minecraft GUI changed after "+count+" input events");
    }
    public int[] call() throws Exception {
        check(0);
        if(screen==null)return new int[]{0};
        int count=0;
        for(int i=0;i<text.length();i++){
            check(count);typed.invoke(screen,text.charAt(i),0);count++;
        }
        if(key>=0){check(count);typed.invoke(screen,'\0',key);count++;}
        return new int[]{count};
    }
}
