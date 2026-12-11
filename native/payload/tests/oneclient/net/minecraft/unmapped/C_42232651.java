package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_42232651 {
    public static class Shadow extends C_42232651 {
        private double f_78826675=999,f_31030949=999,f_97691941=999;
        public String m_98997855(){fixtureTargetRead("name");return "Shadow entity";}
    }
    public static void fixtureTargetRead(String phase){
        String mode=System.getProperty("catfood.fixture.entityReadMode","");
        if(!mode.startsWith(phase+"-"))return;
        Minecraft game=Minecraft.f_33079084;
        if(mode.endsWith("-player"))game.f_28396371=new C_57778754();
        if(mode.endsWith("-world"))game.f_28396371.f_94306729=new C_64041439(false);
        if(mode.endsWith("-target"))game.f_81460813=null;
        if(mode.endsWith("-entity"))game.f_81460813.f_38514196=new C_42232651();
        if(mode.endsWith("-kind"))game.f_81460813.f_92820457=Enum.valueOf(game.f_81460813.f_92820457.getDeclaringClass(),"MISS");
        if(mode.endsWith("-entityworld"))game.f_81460813.f_38514196.f_94306729=new C_64041439(false);
        if(mode.endsWith("-fails"))throw new IllegalStateException("Fixture entity "+phase+" read failed");
    }
    public float f_74900774=-90.5f,f_45219594=22.25f;
    protected void m_35311407(float yaw,float pitch){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Rotation ran off the client thread");
        if(System.getProperty("catfood.fixture.rotationMode","").equals("broken"))throw new IllegalStateException("Fixture rotation failed");
        f_80130373=yaw%360;f_03549461=pitch%360;
        Minecraft.fixtureRotations++;
    }
    public double f_24826402 = 0.125;
    public double f_35148123 = -0.25;
    public double f_21201587 = 0.5;
    public float f_80130373 = -90.5f;
    public float f_03549461 = 22.25f;
    public boolean f_47825615 = false;
    public float f_80036488 = Boolean.getBoolean("catfood.fixture.zeroState") ? 0.0f : 3.75f;
    public volatile int f_41909716 = Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 123456;
    public int f_11819711 = -1;
    private static final java.util.concurrent.atomic.AtomicInteger IDS=new java.util.concurrent.atomic.AtomicInteger();
    private final int id=IDS.incrementAndGet();
    public int m_27036738() { fixtureTargetRead("id");return id; }
    public java.util.UUID m_90846921() { return new java.util.UUID(0,id); }
    public String m_98997855() { fixtureTargetRead("name");return System.getProperty("catfood.fixture.targetMode","").equals("bad-name")?"\uD800":"Fixture entity"; }
    public C_64041439 f_94306729;
    public double f_78826675=12.5, f_31030949=64, f_97691941=-7.25;
    public boolean m_48190713() { fixtureTargetRead("alive");return true; }
    public C_82690114 m_41837471() {
        fixtureTargetRead("bounds");
        if(!Thread.currentThread().getName().equals("Fixture Minecraft")) throw new IllegalStateException("Mob query ran off the client thread");
        if(System.getProperty("catfood.fixture.targetMode","").equals("broken"))throw new IllegalStateException("Fixture target bounds failed");
        if(System.getProperty("catfood.fixture.targetMode","").equals("bad-bounds"))return new C_82690114(2,0,0,1,1,1);
        return new C_82690114(f_78826675-.5,f_31030949,f_97691941-.5,f_78826675+.5,f_31030949+1.8,f_97691941+.5);
    }
}
