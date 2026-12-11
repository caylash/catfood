package net.minecraft.unmapped;
public class C_97595263 {
    public final String name;
    public C_97595263(String name){this.name=name;}
    public String m_76154159(){BoardFixture.client();return name;}
    public String m_68253775(){return "Red team";}
    public String m_92719207(){return "\u00a7c[R] ";}
    public String m_59892403(){return "!";}
    public C_49122968 m_88062935(){return BoardFixture.mode.equals("bad-color")?new C_49122968("bad",16):C_49122968.RED;}
    public boolean m_87103140(){return true;}
    public boolean m_43820849(){return false;}
    public String m_37562640(String name){BoardFixture.client();return m_92719207()+name+m_59892403();}
    public java.util.Collection<String> m_97938750(){
        java.util.List<String> names=new java.util.ArrayList<String>();names.add("Alpha");names.add("Beta");
        if(BoardFixture.mode.equals("empty-names"))names.add("");
        if(BoardFixture.mode.equals("duplicate-members"))names.add("Alpha");
        if(BoardFixture.mode.equals("dense-members"))for(int i=0;i<4096;i++)names.add("member"+i);
        return names;
    }
    public static class ModTeam extends C_97595263 {
        public String name="shadow";
        public ModTeam(){super("mod_team");}
        public String m_37562640(String name){BoardFixture.client();return "mod:"+name;}
        public String m_68253775(){return "Mod team";}
    }
}
