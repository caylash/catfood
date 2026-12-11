package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import com.mojang.authlib.GameProfile;
public class ConnectionFixture {
    public static String mode="",brand="vanilla";
    public static boolean local;
    public static C_88014908 handler=new C_88014908();
    public static C_91543234 server=new C_91543234();
    public static java.util.List<C_97147141> rows;
    static{reset();}
    public static void client(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Connection query off client thread");}
    public static C_88014908 handler(){client();return handler;}
    public static C_91543234 server(){client();return server;}
    public static boolean local(){client();return local;}
    public static String brand(){client();change();return brand;}
    public static void reset(){
        handler=new C_88014908();server=new C_91543234.Shadow();local=false;brand="vanilla";rows=new java.util.ArrayList<C_97147141>();
        C_97147141 a=new C_97147141(2,"Zoe",245,C_06007608.C_36868821.SPECTATOR),b=new C_97147141(1,"Cat \uD83D\uDC08",-1,C_06007608.C_36868821.SURVIVAL);
        a.label=new C_69136080("\u00a7a[VIP] Zoe\u00a7r");rows.add(a);rows.add(b);
    }
    public static void change(){
        Minecraft game=Minecraft.m_20213497();
        if(mode.equals("world-change")){mode="";game.f_28396371.f_94306729=new C_64041439();}
        if(mode.equals("player-change")){mode="";game.f_28396371=new C_57778754();}
        if(mode.equals("handler-change")){mode="";handler=new C_88014908();}
        if(mode.equals("server-change")){mode="";server=new C_91543234();}
        if(mode.equals("local-change")){mode="";local=!local;}
    }
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            if(!line.startsWith("mode:"))throw new IllegalArgumentException(line);
            mode=line.substring(5);reset();if(game.f_28396371==null)game.f_28396371=new C_57778754();else if(game.f_28396371.f_94306729==null)game.f_28396371.f_94306729=new C_64041439();
            C_97147141 a=rows.get(0),b=rows.get(1);
            if(mode.equals("menu"))game.f_28396371=null;
            if(mode.equals("no-world"))game.f_28396371.f_94306729=null;
            if(mode.equals("no-handler"))handler=null;
            if(mode.equals("no-server"))server=null;
            if(mode.equals("singleplayer"))local=true;
            if(mode.equals("no-brand"))brand=null;
            if(mode.equals("updated")){a.ping=42;a.mode=C_06007608.C_36868821.CREATIVE;server.f_20279990="Changed";brand="modded";}
            if(mode.equals("null-mode"))a.mode=null;
            if(mode.equals("not-set"))a.mode=C_06007608.C_36868821.NOT_SET;
            if(mode.equals("empty"))rows.clear();
            if(mode.equals("null-entry"))rows.add(null);
            if(mode.equals("null-profile"))a.account=null;
            if(mode.equals("null-uuid"))a.account=new GameProfile(null,"Fake");
            if(mode.equals("duplicate"))rows.add(a);
            if(mode.equals("null-name"))a.account=new GameProfile(new java.util.UUID(0,2),null);
            if(mode.equals("empty-name"))a.account=new GameProfile(new java.util.UUID(0,2),"");
            if(mode.equals("bad-unicode"))a.label=new C_69136080("\uD800");
            if(mode.equals("nul-name"))a.account=new GameProfile(new java.util.UUID(0,2),"bad\0name");
            if(mode.equals("long-name"))a.account=new GameProfile(new java.util.UUID(0,2),new String(new char[257]).replace('\0','x'));
            if(mode.equals("long-display"))a.label=new C_69136080(new String(new char[4097]).replace('\0','x'));
            if(mode.equals("long-address"))server.f_01631523=new String(new char[1025]).replace('\0','x');
            if(mode.equals("bad-brand"))brand="\uD800";
            if(mode.equals("large-display"))a.label=new C_69136080(new String(new char[4096]).replace('\0','x'));
            if(mode.equals("dense")||mode.equals("maximum")||mode.equals("budget")){
                rows.clear();int count=mode.equals("dense")?4097:mode.equals("maximum")?4096:80;for(int i=0;i<count;i++){C_97147141 entry=new C_97147141(i,"Player",i,C_06007608.C_36868821.SURVIVAL);if(mode.equals("budget"))entry.label=new C_69136080(new String(new char[4096]).replace('\0','x'));rows.add(entry);}
            }
            return "ok";
        }).get();
    }
}
