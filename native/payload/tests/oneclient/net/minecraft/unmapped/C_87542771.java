package net.minecraft.unmapped;

public class C_87542771 {
    public C_88708284 fixtureCursor;
    public C_88708284 m_54140007(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Cursor read off the client thread");
        if(System.getProperty("catfood.fixture.cursorMode","").equals("broken"))throw new IllegalStateException("Fixture cursor read failed");
        return fixtureCursor;
    }
    public int f_13682807 = 0;
    public C_88708284[] f_35249023 = new C_88708284[36];
    public C_88708284[] f_52412003 = new C_88708284[4];
    public C_87542771() {
        String mode=System.getProperty("catfood.fixture.cursorMode","");
        if(!mode.isEmpty()&&!mode.equals("broken")&&!mode.equals("no-inventory"))fixtureCursor=mode.equals("stack")?new C_88708284():new C_88708284(true,17);
        if(mode.equals("negative-count"))fixtureCursor.f_60602012=-1;
        f_35249023[0]=new C_88708284();f_35249023[35]=new C_88708284(true,7);
        if(Boolean.getBoolean("catfood.fixture.scriptScenarios")){f_35249023[0]=new C_88708284(true,248);f_35249023[1]=new C_88708284(true,17);}
        f_52412003[0]=new C_88708284(true,7);f_52412003[2]=new C_88708284(true,300);f_52412003[3]=new C_88708284();
        String snapshot=System.getProperty("catfood.fixture.snapshotMode","");
        if(snapshot.equals("main-length"))f_35249023=new C_88708284[35];
        if(snapshot.equals("armor-length"))f_52412003=new C_88708284[3];
        if(snapshot.equals("selected"))f_13682807=9;
        if(snapshot.equals("empty")){java.util.Arrays.fill(f_35249023,null);java.util.Arrays.fill(f_52412003,null);}
    }
}
