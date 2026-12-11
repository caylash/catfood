package net.minecraft.unmapped;
public class C_30593188 {
    public final String name;public String title;
    public C_30593188(String name,String title){this.name=name;this.title=title;}
    public String m_53291365(){BoardFixture.client();return BoardFixture.mode.equals("bad-name")?"bad\u0000:name":name;}
    public String m_42112106(){BoardFixture.client();BoardFixture.change();return BoardFixture.mode.equals("bad-unicode")?"\uD800":title;}
}
