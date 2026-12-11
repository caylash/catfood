package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_34267874 {
    public boolean m_71565527(C_40996800 player,C_42232651 entity,C_24654288 target){
        checkMore();if(target!=Minecraft.f_33079084.f_81460813||target.f_38514196!=entity||target.f_94083482==null||entity.f_94306729!=player.f_94306729)throw new IllegalStateException("Wrong precise interaction context");
        Minecraft.fixturePreciseCalls++;
        String mode=System.getProperty("catfood.fixture.moreMode","");
        if(mode.equals("at-broken"))throw new IllegalStateException("Fixture precise interaction failed");
        if(mode.equals("at-world-changed"))player.f_94306729=new C_64041439(false);
        if(mode.equals("at-player-changed"))Minecraft.f_33079084.f_28396371=new C_57778754();
        if(mode.equals("at-target-changed"))Minecraft.f_33079084.f_81460813=null;
        if(mode.equals("at-entity-changed"))target.f_38514196=new C_42232651();
        if(mode.equals("at-hit-changed"))target.f_94083482=new C_94584382(0,0,0);
        if(mode.equals("at-held-changed"))player.f_29439708.f_35249023[player.f_29439708.f_13682807]=new C_88708284();
        if(mode.equals("at-slot-changed"))player.f_29439708.f_13682807=player.f_29439708.f_13682807==0?1:0;
        if(mode.equals("at-controller-changed"))Minecraft.f_33079084.f_17639899=new C_34267874();
        if(mode.equals("at-screen-changed"))Minecraft.f_33079084.f_70816363=new C_85740840();
        return mode.equals("at-handled");
    }
    public void m_41462154(C_40996800 player,C_42232651 entity){
        checkMore();if(entity.f_94306729!=player.f_94306729||Minecraft.f_33079084.f_81460813==null||Minecraft.f_33079084.f_81460813.f_38514196!=entity)throw new IllegalStateException("Wrong attack context");
        if(Minecraft.fixtureSwings<=Minecraft.fixtureAttacks)throw new IllegalStateException("Attack ran before hand swing");
        Minecraft.fixtureAttacks++;
    }
    private void checkMore(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("More interaction ran off the client thread");
        if(System.getProperty("catfood.fixture.moreMode","").equals("broken"))throw new IllegalStateException("Fixture more interaction failed");
    }
    public boolean m_13345205(){return System.getProperty("catfood.fixture.moreMode","").equals("extended");}
    public void m_19215196(C_40996800 player){checkMore();Minecraft.fixtureReleases++;player.fixtureUsing=false;}
    public boolean m_00790586(C_40996800 player,C_42232651 entity){
        checkMore();if(entity.f_94306729!=player.f_94306729)throw new IllegalStateException("Wrong entity world");
        Minecraft.fixtureEntityUses++;return !System.getProperty("catfood.fixture.moreMode","").equals("declined");
    }
    public float m_36718273(){return 4.5f;}
    private void checkInteraction(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Interaction ran off the client thread");
        if(System.getProperty("catfood.fixture.interactionMode","").equals("broken"))throw new IllegalStateException("Fixture interaction failed");
    }
    public boolean m_85917970(C_40996800 player,C_64041439 world,C_88708284 stack){
        checkInteraction();if(stack!=player.m_68650840()||world!=player.f_94306729)throw new IllegalStateException("Wrong interaction context");
        Minecraft.fixtureUses++;return !System.getProperty("catfood.fixture.interactionMode","").equals("declined");
    }
    public boolean m_10759796(C_57778754 player,C_34399650 world,C_88708284 stack,C_32594356 pos,C_28786548 face,C_94584382 vec){
        checkInteraction();if(world!=player.f_94306729||stack!=player.m_68650840()||pos==null||face==null||vec==null)throw new IllegalStateException("Wrong block interaction context");
        Minecraft.fixtureInteractions++;return !System.getProperty("catfood.fixture.interactionMode","").equals("declined");
    }
    public C_88708284 m_01117962(int window,int slot,int button,int mode,C_40996800 player){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Container click ran off the client thread");
        if(System.getProperty("catfood.fixture.clickMode","").equals("broken"))throw new IllegalStateException("Fixture container click failed");
        if(window!=player.f_25936683.f_66294390||slot<0||slot>=player.f_25936683.f_84566804.size())throw new IllegalArgumentException("Invalid click target");
        if((mode<0||mode>2)&&mode!=4&&mode!=6||button<0||button>(mode==2?8:mode==1?0:1))throw new IllegalArgumentException("Invalid click mode");
        Minecraft.fixtureClicks++;Minecraft.fixtureLastClick=window+" "+slot+" "+button+" "+mode;
        if(mode==0&&button==0){
            C_12356698 target=player.f_25936683.f_84566804.get(slot);
            C_88708284 previous=target.m_96527510();target.fixtureSet(player.f_29439708.fixtureCursor);player.f_29439708.fixtureCursor=previous;
        }
        if(mode==4&&player.f_29439708.fixtureCursor==null){
            C_12356698 target=player.f_25936683.f_84566804.get(slot);
            C_88708284 stack=target.m_96527510();
            if(stack!=null){stack.f_60602012-=button==0?1:stack.f_60602012;if(stack.f_60602012<=0)target.fixtureSet(null);}
        }
        return null;
    }
}
