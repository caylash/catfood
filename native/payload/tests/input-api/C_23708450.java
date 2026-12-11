package net.minecraft.unmapped;
public class C_23708450 {
    private static final C_31402669 f_01666888=new C_31402669();
    private boolean f_12238520;
    private int code;
    public int presses;
    static {new C_23708450(17);new C_23708450(30);new C_23708450(57);new C_23708450(18);new C_23708450(-100);new C_23708450(-99);for(int i=70;i<=86;i++)new C_23708450(i);}
    public C_23708450(int code){this.code=code;f_01666888.entries.put(code,this);}
    public int m_31350030(){InputFixture.client();return code;}
    public static void m_48437315(int code) throws Exception {InputFixture.client();C_23708450 binding=(C_23708450)f_01666888.entries.get(code);if(binding!=null){binding.presses++;java.util.concurrent.CountDownLatch gate=InputFixture.gate;if(gate!=null)gate.await();}}
    public static C_23708450 fixture(int code){return (C_23708450)f_01666888.entries.get(code);}
    public void fixtureClear(){f_12238520=false;}
    public boolean held(){return f_12238520;}
    public void rebind(int next){f_01666888.entries.remove(code);code=next;f_01666888.entries.put(next,this);}
}
