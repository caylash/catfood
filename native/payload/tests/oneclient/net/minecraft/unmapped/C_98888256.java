package net.minecraft.unmapped;
public class C_98888256 {
    public static C_80713356 f_01608225=new C_80713356();
    public static class ModItem extends C_98888256 {public ModItem(boolean durable){super(durable);}}
    public C_98888256(boolean durable){
        String mode=System.getProperty("catfood.fixture.itemMode","");
        int id=mode.equals("modded")?(durable?12001:12000):264;
        String name=mode.equals("modded")?(durable?"catfoodtest:custom_tool":"catfoodtest:custom_gem"):"minecraft:diamond";
        if(mode.equals("negative"))id=-1;
        if(mode.equals("bad-name"))name="invalid\u0000:name";
        if(!mode.equals("unregistered"))f_01608225.fixtureRegister(this,id,name);
    }
    public String m_27822537(){return "item.diamond";}
    public static int m_18004261(C_98888256 item){return f_01608225.fixtureId(item);}
}
