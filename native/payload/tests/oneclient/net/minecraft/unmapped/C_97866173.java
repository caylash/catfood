package net.minecraft.unmapped;

public class C_97866173 {
    private static class BadCause extends IllegalStateException {
        BadCause(){super("Fixture cause is unavailable");}
        @Override public synchronized Throwable getCause(){throw new IllegalStateException("Cause accessor failed");}
    }
    private static RuntimeException failure(){
        String mode=System.getProperty("catfood.fixture.errorMode","");
        if(mode.equals("bad-cause"))return new BadCause();
        if(mode.equals("cycle")){
            IllegalStateException first=new IllegalStateException("Fixture cause cycle A"),second=new IllegalStateException("Fixture cause cycle B");
            first.initCause(second);second.initCause(first);return first;
        }
        RuntimeException result=new IllegalStateException("Fixture HUD failure \uD83D\uDC08");
        for(int i=0;i<(mode.equals("chain")?4:mode.equals("long-chain")?20:0);i++)result=new RuntimeException("Fixture wrapped error",result);
        return result;
    }
    public void m_62518566(String text,boolean colorCycle) {
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("HUD write ran off the client thread");
        if(colorCycle||text==null||text.length()>256||text.indexOf('\0')>=0||text.indexOf('\n')>=0||text.indexOf('\r')>=0)throw new IllegalArgumentException("Invalid HUD arguments");
        if(text.equals("reject HUD"))throw failure();
        String ascii=new String(new char[256]).replace('\0','x');
        String unicode=new String(new char[128]).replace("\0","\uD83D\uDC08");
        if(!text.isEmpty()&&!text.equals("\u00a7aHUD cat \uD83D\uDC08")&&!text.equals(ascii)&&!text.equals(unicode)&&!text.equals("HUD recovered")&&!text.startsWith("\u00a7aHP "))throw new IllegalArgumentException("Unexpected HUD text: "+text);
    }
}
