package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_40735137 {
    private static java.util.Map<Class<?>,Object> f_10849498=fixtureNames();
    private static java.util.Map<Class<?>,Object> fixtureNames(){
        if(System.getProperty("catfood.fixture.tileMode","").equals("broken-map"))return null;
        java.util.Map<Class<?>,Object> map=new java.util.HashMap<>();
        map.put(C_40735137.class,"Chest");map.put(CustomMachine.class,"catfoodtest:machine");map.put(Shadow.class,"catfoodtest:shadow");return map;
    }
    public static class CustomMachine extends C_40735137 {
        public CustomMachine(C_64041439 world,C_32594356 position){super(world,position);}
        public void m_55164141(C_74087615 tag){super.m_55164141(tag);tag.fixtureTags.put("Energy",new C_97075175.Numeric(4,1234567890123456789L,0));}
    }
    public static class Shadow extends C_40735137 {
        private static java.util.Map<Class<?>,Object> f_10849498=new java.util.HashMap<>();
        public Shadow(C_64041439 world,C_32594356 position){super(world,position);}
    }
    private C_64041439 world;
    private C_32594356 position;
    private boolean invalid;
    public boolean fixtureWritten;
    private final String mode=System.getProperty("catfood.fixture.tileMode","");
    public C_40735137(C_64041439 world,C_32594356 position){
        this.world=mode.equals("wrong-world")?new C_64041439(false):mode.equals("null-world")?null:world;
        this.position=mode.equals("null-position")?null:mode.equals("wrong-position")?new C_32594356(position.m_32364273()+1,position.m_62825721(),position.m_23514936()):position;
        invalid=mode.equals("invalid");
        if(f_10849498!=null){
            if(mode.equals("unregistered"))f_10849498.remove(getClass());
            if(mode.equals("bad-id"))f_10849498.put(getClass(),Integer.valueOf(42));
            if(mode.equals("empty-id"))f_10849498.put(getClass(),"");
            if(mode.equals("control-id"))f_10849498.put(getClass(),"bad\u0000id");
            if(mode.equals("long-id"))f_10849498.put(getClass(),new String(new char[16385]).replace('\0','x'));
            if(mode.equals("unicode-id"))f_10849498.put(getClass(),"\uD800");
        }
    }
    private static void thread(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Block entity query ran off the client thread");}
    public void fixtureInvalidate(){invalid=true;}
    public C_64041439 m_37972101(){thread();return world;}
    public C_32594356 m_98430793(){thread();return position;}
    public boolean m_36387514(){thread();return invalid;}
    public void m_55164141(C_74087615 tag){
        thread();if(mode.equals("broken-write"))throw new IllegalStateException("Fixture block entity writer failed");
        Object id=f_10849498.get(getClass());if(!(id instanceof String))throw new IllegalStateException("Unregistered block entity");
        tag.fixtureTags.put("id",new C_97075175.Text((String)id));
        tag.fixtureTags.put("x",new C_97075175.Numeric(3,position.m_32364273(),0));
        tag.fixtureTags.put("y",new C_97075175.Numeric(3,position.m_62825721(),0));
        tag.fixtureTags.put("z",new C_97075175.Numeric(3,position.m_23514936(),0));
        tag.fixtureTags.put("CustomName",new C_97075175.Text("Fixture chest"));tag.fixtureTags.put("Items",new C_79370641());
        C_74087615 extra=C_74087615.fixtureCreate(7);if(extra!=null)tag.fixtureCopy(extra);
        fixtureWritten=true;
        if(mode.equals("invalidated"))invalid=true;
        if(mode.equals("moved"))position=new C_32594356(position.m_32364273()+1,position.m_62825721(),position.m_23514936());
        if(mode.equals("world-changed"))Minecraft.f_33079084.f_28396371.f_94306729=new C_34399650();
        if(mode.equals("player-changed"))Minecraft.f_33079084.f_28396371=new C_57778754();
    }
}
