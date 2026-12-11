package net.minecraft.unmapped;
public class C_26934808 {
    private static java.util.Map<Object,C_26934808> f_82050280;
    public final int f_00979005;
    public C_26934808(int id){this.f_00979005=id;}
    static{reset();}
    public static void reset(){f_82050280=new java.util.HashMap<Object,C_26934808>();f_82050280.put("minecraft:speed",new C_26934808(1));f_82050280.put("minecraft:jump_boost",new C_26934808(8));f_82050280.put("example:haste",new C_26934808(100));}
    public static void broken(String mode){
        if(mode.equals("null-registry"))f_82050280=null;
        if(mode.equals("bad-effect-id"))f_82050280.put("invalid",new C_26934808(1));
        if(mode.equals("unregistered"))f_82050280.clear();
        if(mode.equals("alias"))f_82050280.put("aaa:speed",f_82050280.get("minecraft:speed"));
    }
}
