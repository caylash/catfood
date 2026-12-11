package net.minecraft.unmapped;

public class C_30281404 {
    private final int id,amplifier,duration;
    private final String name;
    private final boolean ambient,particles;
    public C_30281404(int id,String name,int amplifier,int duration,boolean ambient,boolean particles) {
        this.id=id;this.name=name;this.amplifier=amplifier;this.duration=duration;this.ambient=ambient;this.particles=particles;
    }
    public int m_18765928(){return id;}
    public int m_93377630(){return amplifier;}
    public int m_58936292(){return System.getProperty("catfood.fixture.effectsMode","").equals("negative")?-1:duration;}
    public boolean m_46679593(){return ambient;}
    public boolean m_34581505(){return particles;}
    public String m_09573093(){return System.getProperty("catfood.fixture.effectsMode","").equals("bad-name")?"\uD800":name;}
}
