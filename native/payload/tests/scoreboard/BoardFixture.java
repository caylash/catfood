package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class BoardFixture {
    public static String mode="";private static C_73166169 board;
    public static void client(){if(!Thread.currentThread().getName().startsWith("Fixture "))throw new IllegalStateException("Scoreboard read off the client thread");}
    public static C_73166169 read(C_64041439 world){client();if(mode.equals("null"))return null;if(board==null)board=new C_73166169();return board;}
    public static String playerName(){return Minecraft.m_20213497().f_28396371.m_98997855();}
    public static void change(){
        Minecraft game=Minecraft.m_20213497();
        if(mode.equals("world-change")){mode="";game.f_28396371.f_94306729=new C_64041439();}
        if(mode.equals("player-change")){mode="";game.f_28396371=new C_57778754();}
        if(mode.equals("board-change")){mode="";board=new C_73166169();}
    }
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            if(line.startsWith("mode:")){mode=line.substring(5);board=null;return "ok";}
            if(line.startsWith("title:")){read(game.f_28396371.f_94306729).rank.title=line.substring(6);return "ok";}
            throw new IllegalArgumentException(line);
        }).get();
    }
}
