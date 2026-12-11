package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_24654288 {
    public enum C_25850426 { MISS, BLOCK, ENTITY }
    public C_25850426 f_92820457;
    public C_42232651 f_38514196;
    public C_28786548 f_72698539=C_28786548.UP;
    public C_94584382 f_94083482=new C_94584382.Shadow(12.5,65,-9);
    private final C_32594356 position;
    public C_24654288(String kind, C_32594356 position) {
        this.f_92820457 = Enum.valueOf(C_25850426.class, kind);
        this.position = position;
    }
    public C_32594356 m_76126067() {
        if(Boolean.getBoolean("catfood.fixture.targetChecks")&&!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Target coordinates read off the client thread");
        String mode=System.getProperty("catfood.fixture.targetReadMode","");
        if(mode.equals("position-world-changed"))Minecraft.f_33079084.f_28396371.f_94306729=new C_64041439(false);
        if(mode.equals("position-player-changed"))Minecraft.f_33079084.f_28396371=new C_57778754();
        return position;
    }
}
