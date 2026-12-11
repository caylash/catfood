package net.minecraft.unmapped;

public class C_21461336 extends C_42232651 {
    private final boolean alive;
    private String f_78826675="shadow coordinate";
    public C_21461336(double z,boolean alive) { f_97691941=z;this.alive=alive; }
    @Override public boolean m_48190713() { return alive; }
    @Override public String m_98997855() {
        return System.getProperty("catfood.fixture.mobMode","").equals("bad-name") ? "\uD800" : "Fixture mob \uD83D\uDC04";
    }
    public float m_09697920() {
        String mode=System.getProperty("catfood.fixture.mobMode","");
        if(mode.equals("broken"))throw new IllegalStateException("Expected mob health failure");
        return mode.equals("non-finite")?Float.NaN:10.5f;
    }
    public float m_42484344() { return 20; }
}
