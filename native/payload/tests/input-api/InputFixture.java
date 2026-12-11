package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class InputFixture {
    public static volatile java.util.concurrent.CountDownLatch gate;
    private static C_23708450 previous;
    public static void client(){if(!Thread.currentThread().getName().startsWith("Fixture "))throw new IllegalStateException("Binding operation off client thread");}
    public static String command(String line) throws Exception {
        if(line.equals("stall-tick")){gate=new java.util.concurrent.CountDownLatch(1);return "ok";}
        if(line.equals("release-tick")){gate.countDown();gate=null;return "ok";}
        Minecraft game=Minecraft.m_20213497();
        return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            C_23708450 forward=C_23708450.fixture(17),left=C_23708450.fixture(30),attack=C_23708450.fixture(-100);
            if(line.equals("inactive")){org.lwjgl.opengl.Display.active=false;return "ok";}
            if(line.equals("active")){org.lwjgl.opengl.Display.active=true;return "ok";}
            if(line.equals("screen-open")){game.f_70816363=new C_85740840();return "ok";}
            if(line.equals("screen-close")){game.f_70816363=null;return "ok";}
            if(line.equals("world-change")){game.f_28396371.f_94306729=new C_64041439();return "ok";}
            if(line.equals("player-change")){game.f_28396371=new C_57778754();return "ok";}
            if(line.equals("physical-on")){org.lwjgl.input.Keyboard.fixtureHeld=true;return "ok";}
            if(line.equals("physical-off")){org.lwjgl.input.Keyboard.fixtureHeld=false;forward.fixtureClear();left.fixtureClear();return "ok";}
            if(line.equals("old-held"))return previous!=null&&previous.held()?"1":"0";
            if(line.equals("rebind")){previous=forward;forward.rebind(48);return "ok";}
            if(line.equals("reset-bind")){C_23708450.fixture(48).rebind(17);return "ok";}
            if(line.equals("replace-bind")){previous=forward;new C_23708450(17);return "ok";}
            if(line.equals("lease")){
                Class<?> type=Class.forName("catfood.runtime.v46.InputBridge");Object root=type.getConstructor(Object.class).newInstance(game);
                Object task=type.getConstructor(type,int.class,int.class,boolean.class).newInstance(root,1,17,true);type.getMethod("call").invoke(task);return "ok";
            }
            if(line.equals("stats")){int threads=0;for(Thread thread:Thread.getAllStackTraces().keySet())if(thread.getName().equals("Catfood input watchdog")&&thread.isAlive())threads++;return (forward==null?0:forward.held()?1:0)+" "+(left.held()?1:0)+" "+(attack.held()?1:0)+" "+(forward==null?0:forward.presses)+" "+attack.presses+" "+threads;}
            throw new IllegalArgumentException(line);
        }).get();
    }
}
