package net.minecraft.unmapped;
public class C_38554624 {
    public static C_88121482 f_49683873=new C_88121482();
    public static String m_54126296(String key,Object... args){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Translation off client thread");
        String text=(String)f_49683873.f_70417737.get(key);
        if(DisplayFixture.mode.equals("locale-change"))f_49683873=new C_88121482();
        if(DisplayFixture.mode.equals("map-change"))f_49683873.f_70417737=new java.util.HashMap<String,Object>();
        if(DisplayFixture.mode.equals("template-change"))f_49683873.f_70417737.put(key,"Changed");
        try{return String.format(text,args);}catch(java.util.IllegalFormatException error){return "Format error: "+text;}
    }
}
