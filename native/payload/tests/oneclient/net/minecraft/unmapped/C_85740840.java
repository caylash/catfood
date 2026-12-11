package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class C_85740840 {
    public java.util.List<Object> f_78519977=C_85125467.fixtureButtons();
    private static String mode(){return System.getProperty("catfood.fixture.screenMode","");}
    public int f_05230747=mode().equals("zero")?0:mode().equals("negative")?-1:mode().equals("huge")?32769:427;
    public int f_07021018=mode().equals("zero")?0:mode().equals("negative-height")?-1:mode().equals("huge-height")?32769:240;
    public boolean fixturePressed;
    private static void guiThread(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("GUI input ran off the client thread");}
    protected void m_23755539(int x,int y,int button){
        guiThread();Minecraft.fixtureGuiPresses++;Minecraft.fixtureGuiLastX=x;Minecraft.fixtureGuiLastY=y;Minecraft.fixtureGuiLastButton=button;fixturePressed=true;
        String mode=System.getProperty("catfood.fixture.guiClickMode","");
        if(mode.equals("press-changed")){Minecraft.f_33079084.f_70816363=new C_85740840();return;}
        if(mode.equals("press-closes")){Minecraft.f_33079084.f_70816363=null;return;}
        if(mode.equals("press-fails")||mode.equals("both-fail"))throw new IllegalStateException("Fixture GUI press failed");
        if(button==0&&f_78519977!=null)for(Object value:f_78519977){
            C_85125467 b=(C_85125467)value;
            if(b.f_89460239&&b.f_59331544&&x>=b.f_99054304&&y>=b.f_24716782&&x<b.f_99054304+b.f_64784750&&y<b.f_24716782+b.f_00173992)Minecraft.fixtureGuiActivations++;
        }
    }
    protected void m_29116903(char typed,int key){
        guiThread();Minecraft.fixtureGuiTypedEvents++;Minecraft.fixtureGuiTypedLastKey=key;Minecraft.fixtureGuiTypedLastChar=typed;
        String mode=System.getProperty("catfood.fixture.guiTypeMode","");
        if(key==0&&typed!=0&&!mode.equals("ignored"))Minecraft.fixtureGuiTyped.append(typed);
        if(mode.equals("text-fails"))throw new IllegalStateException("Fixture GUI key handler failed");
        if(mode.equals("text-changed")){Minecraft.f_33079084.f_70816363=new C_85740840();return;}
        if(mode.equals("text-closes")){Minecraft.f_33079084.f_70816363=null;return;}
        if(mode.equals("text-resized")){this.f_05230747=300;this.f_07021018=200;}
        if(key==1||key>0&&mode.equals("key-closes"))Minecraft.f_33079084.f_70816363=null;
    }
    protected void m_47537840(int x,int y,int button){
        guiThread();Minecraft.fixtureGuiReleases++;fixturePressed=false;
        String mode=System.getProperty("catfood.fixture.guiClickMode","");
        if(mode.equals("release-fails")||mode.equals("both-fail"))throw new IllegalStateException("Fixture GUI release failed");
    }
    public static class Shadow extends C_85740840 {
        public int f_05230747=999,f_07021018=999;
        protected void m_23755539(int x,int y,int button){Minecraft.fixtureGuiOverrides++;super.m_23755539(x,y,button);}
        protected void m_29116903(char typed,int key){Minecraft.fixtureGuiTypedOverrides++;super.m_29116903(typed,key);}
        protected void m_47537840(int x,int y,int button){Minecraft.fixtureGuiOverrides++;super.m_47537840(x,y,button);}
    }
}
