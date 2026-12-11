package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_57778754 extends C_40996800 {
    public float f_74900774=999,f_45219594=999; // Deliberately shadow Entity's render fields.
    public Object m_15592321(boolean all){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Drop ran off the client thread");
        if(System.getProperty("catfood.fixture.moreMode","").equals("broken"))throw new IllegalStateException("Fixture drop failed");
        C_88708284 stack=m_68650840();if(stack==null)throw new IllegalStateException("Drop called on an empty hand");
        Minecraft.fixtureDropCalls++;Minecraft.fixtureDropAll=all;
        int count=all?stack.f_60602012:1;Minecraft.fixtureDroppedItems+=count;stack.f_60602012-=count;
        if(stack.f_60602012<=0)f_29439708.f_35249023[f_29439708.f_13682807]=null;
        return null;
    }
    public void m_13107648(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Container close ran off the client thread");
        if(System.getProperty("catfood.fixture.closeMode","").equals("broken"))throw new IllegalStateException("Fixture container close failed");
        Minecraft.fixtureLastClosed=f_25936683.f_66294390;Minecraft.fixtureCloses++;
        f_25936683=new C_46053237();f_25936683.f_66294390=0;
        f_29439708.fixtureCursor=null;Minecraft.f_33079084.f_70816363=null;
    }
    public void m_68509015(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Swing ran off the client thread");
        if(System.getProperty("catfood.fixture.actionMode","").equals("broken"))throw new IllegalStateException("Fixture swing failed");
        Minecraft.fixtureSwings++;
        String attackMode=System.getProperty("catfood.fixture.moreMode","");
        if(attackMode.equals("swing-world-changed"))f_94306729=new C_34399650();
        if(attackMode.equals("swing-target-changed"))Minecraft.f_33079084.f_81460813=null;
        if(attackMode.equals("swing-screen-changed"))Minecraft.f_33079084.f_70816363=new C_85740840();
    }
    public void m_48388745(boolean enabled){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Sprint write ran off the client thread");
        if(System.getProperty("catfood.fixture.actionMode","").equals("broken"))throw new IllegalStateException("Fixture sprint failed");
        fixtureSprinting=enabled;Minecraft.fixtureSprints++;
    }
    public java.util.Collection<C_30281404> m_90679760() {
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Effects read off the client thread");
        String mode=System.getProperty("catfood.fixture.effectsMode","");
        if(mode.equals("broken"))throw new IllegalStateException("Fixture effect collection failed");
        java.util.ArrayList<C_30281404> result=new java.util.ArrayList<>();
        if(Boolean.getBoolean("catfood.fixture.zeroState"))return result;
        if(mode.equals("dense")||mode.equals("huge")) {
            for(int id=mode.equals("huge")?256:255;id>=0;id--)result.add(new C_30281404(id,"potion.fixture",0,40,false,true));
            return result;
        }
        result.add(new C_30281404(5,"potion.damageBoost",0,0,true,false));
        result.add(new C_30281404(1,"potion.moveSpeed",1,321,false,true));
        result.add(new C_30281404(8,"potion.jump \uD83D\uDC08",0,1200,false,true));
        if(mode.equals("duplicate"))result.add(new C_30281404(1,"potion.duplicate",0,1,false,false));
        if(mode.equals("null-entry"))result.add(null);
        return result;
    }
    public void m_28323918(C_95231345 component) {
        if (!Thread.currentThread().getName().equals("Fixture Minecraft")) throw new IllegalStateException("Local message ran off the client thread");
        String message = component.text();
        if (message.equals("reject local")) throw new IllegalStateException("Expected local message failure");
        String large = "local " + new String(new char[4090]).replace('\0', 'x');
        String emoji = "local " + new String(new char[2045]).replace("\0", "\uD83D\uDC08");
        if (!message.equals("local hello \uD83D\uDC08\nsecond line") && !message.equals(large) && !message.equals(emoji)
                && !message.equals("local recovered") && !message.equals("OneClientFixture: 18.5 / 40.0 HP")) {
            throw new IllegalArgumentException("Unexpected local message: " + message);
        }
    }
    public void m_83442988(String message) {
        if (!Thread.currentThread().getName().equals("Fixture Minecraft")) throw new IllegalStateException("Chat ran off the client thread");
        if (!"hello from Catfood".equals(message) && !"unicode \uD83D\uDC08".equals(message)) throw new IllegalArgumentException(message);
    }
}
