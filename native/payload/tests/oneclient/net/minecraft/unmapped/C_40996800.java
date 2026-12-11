package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_40996800 extends C_42232651 {
    public void m_13107648(){throw new IllegalStateException("Expected the client player closeScreen override");}
    public boolean fixtureRemote=false,fixtureAlive=true;
    private java.util.UUID fixtureUuid=java.util.UUID.fromString("12345678-1234-5678-9abc-def012345678");
    private String fixtureName="OneClientFixture";
    public C_40996800(){
        f_94306729=Boolean.getBoolean("catfood.fixture.noWorld")?null:new C_34399650();
        if(f_94306729!=null)f_94306729.f_51003174.add(this);
    }
    public C_40996800(C_64041439 world){
        fixtureRemote=true;f_94306729=world;
        fixtureUuid=new java.util.UUID(0,m_27036738());fixtureName="Remote \uD83D\uDC08 "+m_27036738();
    }
    public C_46053237 f_25936683=System.getProperty("catfood.fixture.containerMode","").equals("null-container")?null:System.getProperty("catfood.fixture.containerMode","").equals("shadowed")?new C_46053237.Shadow():new C_46053237();
    public C_24654288 m_85711859(double distance, float partialTicks) {
        if (!Thread.currentThread().getName().equals("Fixture Minecraft")) throw new IllegalStateException("Ray trace ran off the client thread");
        if (partialTicks!=1.0f || distance<=0 || distance>128) throw new IllegalArgumentException("Invalid ray arguments");
        String mode = System.getProperty("catfood.fixture.worldMode", "");
        if (mode.equals("broken")) throw new IllegalStateException("Expected ray failure \uD83D\uDC08");
        if (mode.equals("long-error")) throw C_64041439.longFailure();
        if (distance<3 || mode.equals("unloaded")) return null;
        String kind = mode.equals("miss") ? "MISS" : mode.equals("entity") ? "ENTITY" : "BLOCK";
        String readMode=System.getProperty("catfood.fixture.targetReadMode","");
        if(readMode.equals("world-changed"))f_94306729=new C_64041439(false);
        if(readMode.equals("player-changed"))Minecraft.f_33079084.f_28396371=new C_57778754();
        C_24654288 hit=new C_24654288(kind,readMode.equals("missing-position")?null:new C_32594356(12,63,-8));
        if(readMode.equals("missing-vector"))hit.f_94083482=null;
        if(readMode.equals("non-finite-vector"))hit.f_94083482.f_96140729=Double.NaN;
        if(readMode.equals("missing-face"))hit.f_72698539=null;
        if(readMode.equals("face-north"))hit.f_72698539=C_28786548.NORTH;
        if(readMode.equals("bad-kind"))hit.f_92820457=null;
        return hit;
    }
    public C_81721916 f_77844715 = Boolean.getBoolean("catfood.fixture.brokenState")||System.getProperty("catfood.fixture.localPlayerMode","").equals("no-capabilities") ? null : new C_81721916();
    public int m_57296419() {
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected air failure");
        return Boolean.getBoolean("catfood.fixture.zeroState") ? -5 : 280;
    }
    private void checkUseState() {
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected use state failure");
    }
    public float m_25185826() { checkUseState(); return Boolean.getBoolean("catfood.fixture.zeroState") ? 0.0f : 6.5f; }
    public boolean fixtureUsing=!Boolean.getBoolean("catfood.fixture.zeroState");
    public boolean m_14571956() { checkUseState(); return fixtureUsing; }
    public int m_42839784() { checkUseState(); return Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 8; }
    public int m_91163182() { checkUseState(); return Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 24; }
    public boolean m_18110524() { checkUseState(); return Boolean.getBoolean("catfood.fixture.zeroState"); }
    public int f_51635995 = Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 7;
    public float m_42484344() {
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected max health failure");
        return 40.0f;
    }
    public float m_75246573() { return Boolean.getBoolean("catfood.fixture.zeroState") ? 0.0f : 1.54f; }
    public boolean m_48190713() { return fixtureAlive&&!Boolean.getBoolean("catfood.fixture.zeroState"); }
    public boolean m_26067036() { return !Boolean.getBoolean("catfood.fixture.zeroState"); }
    public boolean m_16897760() { return Boolean.getBoolean("catfood.fixture.zeroState"); }
    public boolean m_52552341() {
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected burning failure");
        return !Boolean.getBoolean("catfood.fixture.zeroState");
    }
    public java.util.UUID m_90846921() {
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected UUID failure");
        return System.getProperty("catfood.fixture.localPlayerMode","").equals("no-uuid")||fixtureRemote&&System.getProperty("catfood.fixture.playerMode","").equals("null-uuid")?null:fixtureUuid;
    }
    public int f_48390255 = Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 12;
    public int f_53417378 = Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 240;
    public float f_61630801 = Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 0.375f;
    public volatile boolean fixtureSprinting=!Boolean.getBoolean("catfood.fixture.zeroState");
    public boolean m_27780286() { return fixtureSprinting; }
    public boolean m_40164672() { return Boolean.getBoolean("catfood.fixture.zeroState"); }
    public int m_75145386() { return Boolean.getBoolean("catfood.fixture.zeroState") ? 0 : 15; }
    public C_87542771 f_29439708 = System.getProperty("catfood.fixture.cursorMode","").equals("no-inventory")?null:new C_87542771();
    public C_88708284 m_68650840() { return Boolean.getBoolean("catfood.fixture.emptyHand") ? null : f_29439708.f_35249023[f_29439708.f_13682807]; }
    public C_21828899 m_78327552() { return System.getProperty("catfood.fixture.localPlayerMode","").equals("no-food")?null:new C_21828899(); }
    public float m_09697920() {
        if(Boolean.getBoolean("catfood.fixture.playerChecks")&&!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Player snapshot ran off the client thread");
        if(System.getProperty("catfood.fixture.localPlayerMode","").equals("non-finite"))return Float.NaN;
        if(fixtureRemote){
            String mode=System.getProperty("catfood.fixture.playerMode","");
            if(mode.equals("broken"))throw new IllegalStateException("Fixture player health failed");
            if(mode.equals("non-finite"))return Float.NaN;
        }
        if (Boolean.getBoolean("catfood.fixture.hangHealth")) {
            try { Thread.sleep(8000); } catch (InterruptedException exception) { throw new RuntimeException(exception); }
        }
        return 18.5f;
    }
    public String m_98997855() { return fixtureRemote&&System.getProperty("catfood.fixture.playerMode","").equals("bad-name")?"\uD800":fixtureName; }
}
