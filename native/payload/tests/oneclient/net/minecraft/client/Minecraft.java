package net.minecraft.client;
import net.minecraft.unmapped.C_40996800;

import net.minecraft.unmapped.C_57778754;
import net.minecraft.unmapped.C_64041439;
import net.minecraft.unmapped.C_85740840;
import net.minecraft.unmapped.C_32232284;
import net.minecraft.unmapped.C_24654288;
import net.minecraft.unmapped.C_42232651;
import net.minecraft.unmapped.C_21461336;
import net.minecraft.unmapped.C_97866173;
import net.minecraft.unmapped.C_34267874;
import net.minecraft.unmapped.C_46053237;
import net.minecraft.unmapped.C_87711245;
import net.minecraft.unmapped.C_88708284;
import net.minecraft.unmapped.C_32594356;
import net.minecraft.unmapped.C_85589673;
import net.minecraft.unmapped.C_94584382;

public class Minecraft {
    public static int fixtureGuiTypedEvents,fixtureGuiTypedOverrides,fixtureGuiTypedLastKey=-1,fixtureGuiTypedLastChar=-1;
    public static final StringBuilder fixtureGuiTyped=new StringBuilder();
    public static String fixtureGuiTypeActions() throws Exception {return CLIENT.submit(()->{String text=java.util.Base64.getEncoder().encodeToString(fixtureGuiTyped.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));return fixtureGuiTypedEvents+" "+fixtureGuiTypedOverrides+" "+fixtureGuiTypedLastKey+" "+fixtureGuiTypedLastChar+" "+(text.isEmpty()?"-":text);}).get();}
    public static int fixtureGuiPresses,fixtureGuiReleases,fixtureGuiActivations,fixtureGuiOverrides,fixtureGuiLastX=-1,fixtureGuiLastY=-1,fixtureGuiLastButton=-1;
    public static String fixtureGuiActions() throws Exception {return CLIENT.submit(()->fixtureGuiPresses+" "+fixtureGuiReleases+" "+fixtureGuiActivations+" "+(f_33079084.f_70816363!=null&&f_33079084.f_70816363.fixturePressed?1:0)+" "+fixtureGuiOverrides+" "+fixtureGuiLastX+" "+fixtureGuiLastY+" "+fixtureGuiLastButton).get();}
    public static int fixtureRotations,fixturePreciseCalls;
    public static String fixturePreciseActions(){return fixturePreciseCalls+" "+fixtureEntityUses;}
    public static String fixtureRotationActions() throws Exception {
        return CLIENT.submit(()->{C_42232651 p=f_33079084.f_28396371;return fixtureRotations+" "+(p==null?"0 0 0 0":p.f_80130373+" "+p.f_03549461+" "+p.f_74900774+" "+p.f_45219594);}).get();
    }
    public static int fixtureSwings,fixtureSprints;
    public static int fixtureClicks;
    public static int fixtureCloses,fixtureLastClosed=-1;
    public static int fixtureUses,fixtureInteractions;
    public static int fixtureReleases,fixtureEntityUses,fixtureOpens,fixtureAttacks,fixtureDropCalls,fixtureDroppedItems;
    public static boolean fixtureDropAll;
    public static volatile int fixtureInventoryRevision,fixtureClientRevision;
    private static final C_85740840 fixtureClientScreen=new C_85740840();
    public static String fixtureLastClick="-1 -1 -1 -1";
    private static final java.util.concurrent.ExecutorService CLIENT = java.util.concurrent.Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "Fixture Minecraft"); thread.setDaemon(true); return thread;
    });
    private static class Task extends java.util.concurrent.FutureTask<Object> implements com.google.common.util.concurrent.ListenableFuture<Object> {
        Task(Runnable task) { super(task, null); }
        Task(java.util.concurrent.Callable<Object> task) { super(task); }
    }
    public static String fixtureDropActions(){return fixtureDropCalls+" "+fixtureDroppedItems+" "+(fixtureDropAll?1:0);}
    public static String fixtureAttackActions(){return fixtureAttacks+" "+fixtureSwings;}
    public static Minecraft f_33079084 = new Minecraft();
    public C_57778754 f_28396371 = Boolean.getBoolean("catfood.fixture.menu") ? null : new C_57778754();
    public boolean f_92501186 = !Boolean.getBoolean("catfood.fixture.noKeyFocus");
    public int f_31800787 = Boolean.getBoolean("catfood.fixture.zeroState")?0:System.getProperty("catfood.fixture.windowMode","").equals("negative")?-1:System.getProperty("catfood.fixture.windowMode","").equals("huge")?32769:1280;
    public int f_74192110 = Boolean.getBoolean("catfood.fixture.zeroState")?0:720;
    public boolean m_57789599(){
        if(Boolean.getBoolean("catfood.fixture.brokenState"))throw new IllegalStateException("Fixture fullscreen read failed");
        return Boolean.getBoolean("catfood.fixture.clientChecks")?(fixtureClientRevision&1)!=0:Boolean.getBoolean("catfood.fixture.fullscreen");
    }
    public C_85740840 f_70816363 = System.getProperty("catfood.fixture.screenMode","").equals("shadowed")?new C_85740840.Shadow():Boolean.getBoolean("catfood.fixture.containerClose")?fixtureContainerScreen():Boolean.getBoolean("catfood.fixture.keyScreen") ? new C_85740840() : null;
    private C_85740840 fixtureContainerScreen(){
        String mode=System.getProperty("catfood.fixture.closeMode","");
        if(mode.equals("no-screen"))return null;
        if(mode.equals("other-screen"))return new C_85740840();
        C_46053237 container=f_28396371==null?null:f_28396371.f_25936683;
        if(mode.equals("wrong-container"))container=new C_46053237();
        return mode.equals("shadowed")?new C_87711245.Shadow(container):new C_87711245(container);
    }
    public C_24654288 f_81460813 = fixtureTarget();
    public C_97866173 f_28235293 = Boolean.getBoolean("catfood.fixture.missingHud")?null:new C_97866173();
    public C_34267874 f_17639899=(System.getProperty("catfood.fixture.clickMode","").equals("no-controller")||System.getProperty("catfood.fixture.moreMode","").equals("no-controller"))?null:new C_34267874();
    private C_24654288 fixtureTarget() {
        String mode=System.getProperty("catfood.fixture.targetMode","");
        if(mode.equals("none")||f_28396371==null||f_28396371.f_94306729==null)return null;
        C_24654288 hit=new C_24654288(mode.equals("block")?"BLOCK":mode.equals("miss")?"MISS":"ENTITY",mode.equals("block")?new C_32594356(12,65,-9):null);
        String interaction=System.getProperty("catfood.fixture.interactionMode","");
        if(interaction.equals("far"))hit.f_94083482.f_88390642=-100;
        if(interaction.equals("non-finite"))hit.f_94083482.f_96140729=Double.NaN;
        if(mode.equals("missing-vector"))hit.f_94083482=null;
        if(mode.equals("non-finite-vector"))hit.f_94083482.f_95060918=Double.POSITIVE_INFINITY;
        if(mode.equals("null-entity"))return hit;
        if(mode.equals("self")){hit.f_38514196=f_28396371;return hit;}
        C_42232651 entity;
        if(mode.equals("player")) {
            C_57778754 other=new C_57778754();other.f_97691941=-17.25;other.f_94306729=f_28396371.f_94306729;entity=other;
        }else if(mode.equals("shadowed")) {
            entity=new C_42232651.Shadow();
        }else if(mode.equals("entity")||mode.equals("bad-name")||mode.equals("non-finite")||mode.equals("broken")) {
            entity=new C_42232651();entity.f_97691941=-17.25;
        }else entity=new C_21461336(-17.25,!mode.equals("dead"));
        entity.f_97691941=-17.25;
        entity.f_94306729=mode.equals("other-world")?new C_64041439():f_28396371.f_94306729;
        if(mode.equals("non-finite"))entity.f_78826675=Double.NaN;
        if(Boolean.getBoolean("catfood.fixture.moreActions")){
            String extra=System.getProperty("catfood.fixture.moreMode","");
            entity.f_97691941=extra.equals("far")?-100:extra.equals("edge")||extra.equals("extended")?-11:-9.25;
        }
        hit.f_38514196=entity;
        String preciseMode=System.getProperty("catfood.fixture.moreMode","");
        if(preciseMode.equals("bad-hit"))hit.f_94083482.f_96140729=Double.NaN;
        if(preciseMode.equals("missing-hit"))hit.f_94083482=null;
        return hit;
    }
    static {
        if(Boolean.getBoolean("catfood.fixture.clientChecks")){
            java.util.concurrent.ScheduledExecutorService updates=java.util.concurrent.Executors.newSingleThreadScheduledExecutor(r->{Thread t=new Thread(r,"Fixture client revisions");t.setDaemon(true);return t;});
            updates.scheduleAtFixedRate(()->CLIENT.execute(()->{int revision=fixtureClientRevision%30000+1;fixtureClientRevision=revision;f_33079084.f_31800787=revision;f_33079084.f_74192110=revision;f_33079084.f_92501186=(revision&1)!=0;f_33079084.f_70816363=(revision&1)!=0?fixtureClientScreen:null;}),1,1,java.util.concurrent.TimeUnit.MILLISECONDS);
        }
        String dropMode=System.getProperty("catfood.fixture.moreMode","");
        if((dropMode.equals("zero-count")||dropMode.equals("negative-count")||dropMode.equals("one-count"))&&f_33079084.f_28396371!=null){C_88708284 stack=f_33079084.f_28396371.m_68650840();if(stack!=null){if(dropMode.equals("zero-count"))stack.f_60602012=0;if(dropMode.equals("negative-count"))stack.f_60602012=-1;if(dropMode.equals("one-count"))stack.f_60602012=1;}}
        if(Boolean.getBoolean("catfood.fixture.snapshotChecks")){
            java.util.concurrent.ScheduledExecutorService timer=java.util.concurrent.Executors.newSingleThreadScheduledExecutor(r->{Thread t=new Thread(r,"Fixture inventory updates");t.setDaemon(true);return t;});
            timer.scheduleAtFixedRate(()->CLIENT.execute(()->{fixtureInventoryRevision++;if(Boolean.getBoolean("catfood.fixture.playerChecks")&&f_33079084.f_28396371!=null){C_40996800 p=f_33079084.f_28396371;p.f_78826675=fixtureInventoryRevision;p.f_80130373=fixtureInventoryRevision;p.f_48390255=fixtureInventoryRevision;p.f_41909716=fixtureInventoryRevision;}}),1,1,java.util.concurrent.TimeUnit.MILLISECONDS);
        }
        if(Boolean.getBoolean("catfood.fixture.managed")) {
            java.util.concurrent.ScheduledExecutorService ticks=java.util.concurrent.Executors.newSingleThreadScheduledExecutor(r->{Thread thread=new Thread(r,"Fixture tick timer");thread.setDaemon(true);return thread;});
            ticks.scheduleAtFixedRate(()->CLIENT.execute(()->{if(f_33079084.f_28396371!=null)f_33079084.f_28396371.f_41909716++;}),50,50,java.util.concurrent.TimeUnit.MILLISECONDS);
        }
    }
    public void m_52715402(C_85740840 screen){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Inventory opened off the client thread");
        if(System.getProperty("catfood.fixture.moreMode","").equals("broken"))throw new IllegalStateException("Fixture more interaction failed");
        if(!(screen instanceof C_85589673))throw new IllegalArgumentException("Expected player inventory screen");
        f_70816363=screen;f_28396371.f_25936683=((C_85589673)screen).f_76651046;fixtureOpens++;
    }
    public static String fixtureMoreActions() throws Exception {return CLIENT.submit(()->fixtureReleases+" "+fixtureEntityUses+" "+fixtureOpens).get();}
    public static Minecraft m_20213497() { return f_33079084; }
    public static String fixtureActions() throws Exception {
        return CLIENT.submit(()->fixtureSwings+" "+fixtureSprints+" "+(f_33079084.f_28396371!=null&&f_33079084.f_28396371.fixtureSprinting)).get();
    }
    public static String fixtureContainerActions() throws Exception { return CLIENT.submit(()->fixtureClicks+" "+fixtureLastClick).get(); }
    public static String fixtureContainerCloses() throws Exception { return CLIENT.submit(()->fixtureCloses+" "+fixtureLastClosed).get(); }
    public static String fixtureInteractions() throws Exception { return CLIENT.submit(()->fixtureUses+" "+fixtureInteractions).get(); }
    public C_32232284 m_64046137() { return System.getProperty("catfood.fixture.projectionMode","").equals("missing-manager")?null:new C_32232284(); }
    public static void fixtureTransition(String mode) throws Exception {
        CLIENT.submit(()->{
            Minecraft game=f_33079084;
            if(mode.equals("screen-open"))game.f_70816363=new C_87711245(game.f_28396371.f_25936683);
            else if(mode.equals("screen-close"))game.f_70816363=null;
            else if(mode.equals("screen-resize")){game.f_70816363.f_05230747=300;game.f_70816363.f_07021018=200;}
            else if(mode.equals("slot-update"))game.f_28396371.f_25936683.f_84566804.get(0).m_96527510().f_60602012++;
            else if(mode.equals("window-update")){game.f_28396371.f_25936683.f_66294390++;}
            else if(mode.equals("menu")) game.f_28396371=null;
            else if(mode.equals("join")) game.f_28396371=new C_57778754();
            else if(mode.equals("replace")) game.f_28396371.f_94306729=new C_64041439();
            else if(mode.equals("worldless")) game.f_28396371.f_94306729=null;
            else if(mode.equals("respawn")) {
                C_64041439 world=game.f_28396371.f_94306729;
                game.f_28396371=new C_57778754();game.f_28396371.f_94306729=world;
            }else throw new IllegalArgumentException(mode);
        }).get();
    }
    public static int m_10005242() { return Boolean.getBoolean("catfood.fixture.clientChecks")?fixtureClientRevision:Boolean.getBoolean("catfood.fixture.menu")?0:144; }
    public boolean m_67869219() {
        if(Boolean.getBoolean("catfood.fixture.brokenState"))throw new IllegalStateException("Fixture pause read failed");
        if(Boolean.getBoolean("catfood.fixture.clientChecks")){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Client snapshot ran off the client thread");return (fixtureClientRevision&1)!=0;}
        return Boolean.getBoolean("catfood.fixture.paused");
    }
    public boolean m_10057689() {
        if(Boolean.getBoolean("catfood.fixture.brokenState"))throw new IllegalStateException("Fixture singleplayer read failed");
        if(Boolean.getBoolean("catfood.fixture.clientChecks"))return (fixtureClientRevision&1)!=0;
        return Boolean.getBoolean("catfood.fixture.singleplayer");
    }
    public com.google.common.util.concurrent.ListenableFuture<Object> m_78135006(Runnable task) {
        Task queued = new Task(task);

        if (Boolean.getBoolean("catfood.fixture.changedPlayer")) f_28396371 = new C_57778754();
        if (!Boolean.getBoolean("catfood.fixture.stallTasks")) CLIENT.execute(queued);
        return queued;
    }
    public com.google.common.util.concurrent.ListenableFuture<Object> m_34545824(java.util.concurrent.Callable<Object> task) {
        Task queued = new Task(task);
        if(task.getClass().getName().equals("catfood.runtime.v42.GuiKeyAction")){
            String mode=System.getProperty("catfood.fixture.guiTypeMode","");
            if(mode.equals("changed"))f_70816363=new C_85740840();
            if(mode.equals("closed"))f_70816363=null;
            if(mode.equals("resized")&&f_70816363!=null){f_70816363.f_05230747=300;f_70816363.f_07021018=200;}
        }
        if(task.getClass().getName().equals("catfood.runtime.v41.GuiAction")){
            String mode=System.getProperty("catfood.fixture.guiClickMode","");
            if(mode.equals("changed"))f_70816363=new C_85740840();
            if(mode.equals("closed"))f_70816363=null;
            if(mode.equals("resized")&&f_70816363!=null){f_70816363.f_05230747=300;f_70816363.f_07021018=200;}
        }
        if(task.getClass().getName().equals("catfood.runtime.v18.Interaction")){
            String mode=System.getProperty("catfood.fixture.interactionMode","");
            if(mode.equals("slot-changed"))f_28396371.f_29439708.f_13682807=f_28396371.f_29439708.f_13682807==0?1:0;
            if(mode.equals("item-changed"))f_28396371.f_29439708.f_35249023[0]=new C_88708284();
            if(mode.equals("target-changed"))f_81460813=f_81460813==null?fixtureTarget():null;
        }
        if(task.getClass().getName().equals("catfood.runtime.v37.MoreInteraction")){
            String mode=System.getProperty("catfood.fixture.moreMode","");
            if(mode.equals("slot-changed"))f_28396371.f_29439708.f_13682807=f_28396371.f_29439708.f_13682807==0?1:0;
            if(mode.equals("item-changed"))f_28396371.f_29439708.f_35249023[0]=new C_88708284();
            if(mode.equals("hit-changed")&&f_81460813!=null)f_81460813.f_94083482=new C_94584382(0,0,0);
            if(mode.equals("target-changed"))f_81460813=f_81460813==null?fixtureTarget():null;
            if(mode.equals("entity-changed")&&f_81460813!=null){C_21461336 other=new C_21461336(-9.25,true);other.f_94306729=f_28396371.f_94306729;f_81460813.f_38514196=other;}
            if(mode.equals("screen-changed"))f_70816363=new C_85740840();
        }
        if(task.getClass().getName().equals("catfood.runtime.v16.ContainerClose")){
            String mode=System.getProperty("catfood.fixture.closeMode","");
            if(mode.equals("screen-changed"))f_70816363=new C_87711245(f_28396371.f_25936683);
            if(mode.equals("container-changed"))f_28396371.f_25936683=new C_46053237();
            if(mode.equals("window-changed"))f_28396371.f_25936683.f_66294390++;
            if(mode.equals("cursor-changed"))f_28396371.f_29439708.fixtureCursor=new C_88708284();
        }
        if(System.getProperty("catfood.fixture.clickMode","").equals("container-changed"))f_28396371.f_25936683=new C_46053237();
        if(System.getProperty("catfood.fixture.clickMode","").equals("window-changed"))f_28396371.f_25936683.f_66294390++;
        if (Boolean.getBoolean("catfood.fixture.changedPlayer")) f_28396371 = new C_57778754();
        if (System.getProperty("catfood.fixture.worldMode", "").equals("changed")) f_28396371.f_94306729 = new C_64041439();
        if (!Boolean.getBoolean("catfood.fixture.stallTasks")) CLIENT.execute(queued);
        return queued;
    }
}
