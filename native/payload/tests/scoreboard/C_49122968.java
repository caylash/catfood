package net.minecraft.unmapped;
public class C_49122968 {
    public static final C_49122968 RED=new C_49122968("red",12),RESET=new C_49122968("reset",-1);
    private final String name;private final int index;
    public C_49122968(String name,int index){this.name=name;this.index=index;}
    public String m_85650466(){BoardFixture.client();return name;}
    public int m_13275291(){BoardFixture.client();return index;}
}
