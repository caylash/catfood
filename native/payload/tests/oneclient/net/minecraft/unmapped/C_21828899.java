package net.minecraft.unmapped;

public class C_21828899 {
    public int m_29515665() { return 17; }
    public float m_46919241() {
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected saturation failure");
        return Boolean.getBoolean("catfood.fixture.zeroState") ? 0.0f : 4.25f;
    }
}
