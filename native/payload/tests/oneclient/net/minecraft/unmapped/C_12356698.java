package net.minecraft.unmapped;

public class C_12356698 {
    public static class Shadow extends C_12356698 {
        private int f_00184299=-1;
        public Shadow(int id,C_88708284 item){super(id,item);}
    }
    public int f_00184299;
    private C_88708284 item;
    public void fixtureSet(C_88708284 value){item=value;}
    public C_12356698(int id,C_88708284 item){this.f_00184299=id;this.item=item;}
    public C_88708284 m_96527510(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Container read off the client thread");
        if(System.getProperty("catfood.fixture.containerMode","").equals("broken"))throw new IllegalStateException("Fixture slot failure");
        return item;
    }
}
