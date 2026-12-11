package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class PlayerEventsFixture {
    public static double health=18.5;public static int hunger=17,armor=15,reads,effectReads;
    public static String mode="";
    private static java.util.List<C_30281404> effects=new java.util.ArrayList<C_30281404>();
    public static class Shadow extends C_57778754 {private float f_61630801=99;private int f_48390255=-1;private C_87542771 f_29439708=null;}
    public static void client(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Player event read off client thread");}
    public static float health(){client();reads++;Minecraft game=Minecraft.m_20213497();
        if(mode.equals("player-change")){mode="";game.f_28396371=new C_57778754();}
        if(mode.equals("world-change")){mode="";game.f_26407825=new C_34399650();}
        if(mode.equals("attached-change")){mode="";game.f_28396371.f_94306729=new C_64041439();}
        if(mode.equals("inventory-change")){mode="";game.f_28396371.f_29439708=new C_87542771();}
        if(mode.equals("non-finite"))return Float.NaN;
        return (float)health;
    }
    public static int hunger(){client();return hunger;}
    public static int armor(){client();if(mode.equals("armor-broken"))throw new IllegalStateException("Player event armor failed");return armor;}
    public static java.util.Collection<C_30281404> effects(){client();effectReads++;if(mode.equals("effects-broken"))throw new IllegalStateException("Player event effects failed");return effects;}
    private static void join(boolean keepWorld,boolean shadow){
        Minecraft game=Minecraft.m_20213497();C_64041439 world=keepWorld?game.f_26407825:new C_34399650();
        game.f_28396371=shadow?new Shadow():new C_57778754();game.f_28396371.f_94306729=world;game.f_26407825=world;
    }
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            if(line.equals("audit"))return reads+" "+effectReads;
            if(line.equals("reset")){mode="";health=18.5;hunger=17;armor=15;effects.clear();C_26934808.reset();join(false,false);reads=effectReads=0;return "ok";}
            if(line.equals("scalars")){health=12;hunger=10;armor=4;game.f_28396371.f_61630801=.5f;game.f_28396371.f_48390255=20;game.f_28396371.f_29439708.f_13682807=8;return "ok";}
            if(line.equals("replace-changed")){health=5;join(true,false);return "ok";}
            if(line.equals("join-changed")){health=7;join(false,false);return "ok";}
            if(line.startsWith("set:")){
                String[] value=line.split(":",3);double number=Double.parseDouble(value[2]);
                if(value[1].equals("health"))health=number;
                if(value[1].equals("hunger"))hunger=(int)number;
                if(value[1].equals("armor"))armor=(int)number;
                if(value[1].equals("xp"))game.f_28396371.f_61630801=(float)number;
                if(value[1].equals("level"))game.f_28396371.f_48390255=(int)number;
                if(value[1].equals("hotbar"))game.f_28396371.f_29439708.f_13682807=(int)number;
                return "ok";
            }
            if(line.startsWith("effect:")){
                String[] value=line.split(":");int id=Integer.parseInt(value[1]);effects.removeIf(effect->effect.m_18765928()==id);
                if(value.length>2){int amplifier=Integer.parseInt(value[2]),duration=Integer.parseInt(value[3]);boolean ambient=value.length>4&&value[4].equals("1"),particles=value.length<=5||value[5].equals("1");effects.add(new C_30281404(id,"potion.fixture"+id,amplifier,duration,ambient,particles));}
                return "ok";
            }
            if(line.startsWith("mode:")){
                mode=line.substring(5);
                if(mode.equals("bad-effect-name"))effects.add(new C_30281404(1,"\uD800",0,100,false,true));
                if(mode.equals("long-effect-name"))effects.add(new C_30281404(1,new String(new char[257]).replace('\0','x'),0,100,false,true));
                if(mode.equals("duplicate-effect")){effects.add(new C_30281404(1,"potion.a",0,100,false,true));effects.add(new C_30281404(1,"potion.a",0,100,false,true));}
                if(mode.equals("dense-effects"))for(int i=0;i<257;i++)effects.add(new C_30281404(i,"potion.a",0,100,false,true));
                if(mode.equals("negative-effect"))effects.add(new C_30281404(1,"potion.a",0,-1,false,true));
                if(mode.equals("bad-xp"))game.f_28396371.f_61630801=Float.NaN;
                if(mode.equals("bad-hotbar"))game.f_28396371.f_29439708.f_13682807=9;
                if(mode.equals("no-inventory"))game.f_28396371.f_29439708=null;
                C_26934808.broken(mode);return "ok";
            }
            if(line.equals("death")){health=0;game.f_28396371.fixtureAlive=false;return "ok";}
            if(line.equals("revive")){health=20;game.f_28396371.fixtureAlive=true;return "ok";}
            if(line.equals("respawn")){health=20;join(true,false);return "ok";}
            if(line.equals("replace")){join(true,false);return "ok";}
            if(line.equals("shadow")){join(true,true);return "ok";}
            if(line.equals("join")){health=20;join(false,false);return "ok";}
            if(line.equals("absent")){game.f_28396371=null;return "ok";}
            if(line.equals("leave")){game.f_28396371=null;game.f_26407825=null;return "ok";}
            throw new IllegalArgumentException(line);
        }).get();
    }
}
