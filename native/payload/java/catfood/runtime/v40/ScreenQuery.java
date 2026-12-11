package catfood.runtime.v40;
import java.lang.reflect.Field;
import java.util.concurrent.Callable;
import java.util.List;
import java.util.ArrayList;

/** Copies the active screen's identity and scaled GUI dimensions, including at menus. */
public final class ScreenQuery implements Callable<Object[]> {
    private static Field current,width,height,slots,window;
    private static Class<?> containerGui,guiType,buttonType;
    private static Field buttons,buttonLabel;
    private static Field[] buttonFields;
    private final Object client;
    private final boolean includeButtons;
    public ScreenQuery(Object client,boolean includeButtons){this.client=client;this.includeButtons=includeButtons;}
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
        Class<?> container=type(loader,"net.minecraft.client.gui.inventory.GuiContainer","ayl","net.minecraft.unmapped.C_87711245");
        Field nextCurrent=field(game,"currentScreen","m","f_70816363");
        Field nextWidth=field(gui,"width","l","f_05230747"),nextHeight=field(gui,"height","m","f_07021018");
        Field nextSlots=field(container,"inventorySlots","h","f_76651046");
        Field nextWindow=field(nextSlots.getType(),"windowId","d","f_66294390");
        width=nextWidth;height=nextHeight;slots=nextSlots;window=nextWindow;containerGui=container;guiType=gui;current=nextCurrent;
    }
    private static synchronized void prepareButtons(ClassLoader loader) throws Exception {
        if(buttons!=null)return;
        Class<?> type=type(loader,"net.minecraft.client.gui.GuiButton","avs","net.minecraft.unmapped.C_85125467");
        Field list=field(guiType,"buttonList","n","f_78519977"),label=field(type,"displayString","j","f_35112386");
        Field[] fields={field(type,"id","k","f_92999450"),field(type,"xPosition","h","f_99054304"),field(type,"yPosition","i","f_24716782"),field(type,"width","f","f_64784750"),field(type,"height","g","f_00173992"),field(type,"enabled","l","f_89460239"),field(type,"visible","m","f_59331544")};
        buttonType=type;buttonLabel=label;buttonFields=fields;buttons=list;
    }
    public Object[] call() throws Exception {
        prepare(client.getClass().getClassLoader());
        Object screen=current.get(client);
        if(screen==null)return null;
        int[] dimensions={width.getInt(screen),height.getInt(screen)};
        Integer id=null;
        if(containerGui.isInstance(screen)){
            Object container=slots.get(screen);
            if(container==null)throw new IllegalStateException("Screen container is unavailable");
            id=Integer.valueOf(window.getInt(container));
            if(id.intValue()<0)throw new IllegalStateException("Invalid screen window ID");
        }
        Object[][] copied=null;
        if(includeButtons){
            prepareButtons(client.getClass().getClassLoader());
            Object raw=buttons.get(screen);
            if(!(raw instanceof List)||((List<?>)raw).size()>256)throw new IllegalStateException("Invalid GUI button list");
            ArrayList<Object[]> records=new ArrayList<>();
            for(Object button:(List<?>)raw){
                if(records.size()==256||!buttonType.isInstance(button))throw new IllegalStateException("Invalid GUI button entry");
                String label=(String)buttonLabel.get(button);
                if(label!=null&&label.length()>1024)throw new IllegalStateException("GUI button label exceeds 1024 UTF-16 units");
                int[] data=new int[7];
                for(int i=0;i<5;i++)data[i]=buttonFields[i].getInt(button);
                data[5]=buttonFields[5].getBoolean(button)?1:0;data[6]=buttonFields[6].getBoolean(button)?1:0;
                records.add(new Object[]{label,data});
            }
            if(buttons.get(screen)!=raw)throw new IllegalStateException("Minecraft GUI button list changed during the query");
            copied=records.toArray(new Object[records.size()][]);
        }
        if(current.get(client)!=screen)throw new IllegalStateException("Minecraft screen changed during the query");
        return new Object[]{screen.getClass().getName(),id,dimensions,copied};
    }
}
