package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class ResourceFixture {
    public static boolean hold,failPlay;
    public static volatile java.util.concurrent.CountDownLatch playGate;
    public static void client(){if(!Thread.currentThread().getName().startsWith("Fixture "))throw new IllegalStateException("Resource operation off the client thread");}
    public static void seed(){C_98888256.f_01608225.fixtureRegister(new C_98888256(false),12000,"catfoodtest:custom_gem");C_81592558.f_83036452.fixtureRegister(new C_81592558(1,"tile.modded"),9000,"catfoodtest:stone");}
    public static String command(String line) throws Exception {
        if(line.equals("stall-play")){playGate=new java.util.concurrent.CountDownLatch(1);return "ok";}
        if(line.equals("release-play")){playGate.countDown();playGate=null;return "ok";}
        Minecraft game=Minecraft.m_20213497();
        return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            C_95503740 handler=game.m_08508000();
            if(line.equals("hold")){hold=true;return "ok";}
            if(line.equals("release")){hold=false;return "ok";}
            if(line.equals("fail-play")){failPlay=true;return "ok";}
            if(line.startsWith("add:")){handler.add(line.substring(4));return "ok";}
            if(line.startsWith("dense:")){int count=Integer.parseInt(line.substring(6));for(int i=0;i<count;i++)handler.add("catfooddense:"+String.format("%05d",i));return "ok";}
            if(line.equals("bad-key")){handler.add("bad\u0000:key");return "ok";}
            if(line.equals("stats"))return handler.played+" "+handler.stopped+" "+handler.active()+" "+handler.volume+" "+handler.pitch;
            throw new IllegalArgumentException(line);
        }).get();
    }
}
