import catfood.runtime.v34.EffectsQuery;
import catfood.runtime.v34.WorldQuery;
import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.Collection;

/** Verifies that cached reflection metadata never turns into cached game state. */
public final class QueryMetadataTest {
    public Object player;
    public static class Player {
        public Object world;
        public Collection<Object> effects=new ArrayList<>();
        public Collection<Object> getActivePotionEffects(){return effects;}
    }
    public static class Effect {
        public int duration=20;
        public Runnable readHook;
        public int getPotionID(){return 1;}
        public int getAmplifier(){return 0;}
        public int getDuration(){return duration;}
        public boolean getIsAmbient(){return false;}
        public boolean getIsShowParticles(){return true;}
        public String getEffectName(){if(readHook!=null)readHook.run();return "potion.fixture";}
    }
    public static final class ModEffect extends Effect {
        public int getPotionID(){return 2;}
        public int getDuration(){return super.getDuration()+100;}
        public String getEffectName(){return "potion.mod";}
    }
    private static void require(boolean value){if(!value)throw new AssertionError("Stale query state");}
    public static void main(String[] args) throws Exception {
        Thread.currentThread().setName(args[1]);
        QueryMetadataTest client=new QueryMetadataTest();Player player=new Player();client.player=player;
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        Field pf=QueryMetadataTest.class.getField("player"),wf=Player.class.getField("world");
        WorldQuery world=new WorldQuery(client,pf,player,wf,player.world);
        require(world.call()[5]==2);
        System.setProperty("catfood.fixture.difficulty","3");System.setProperty("catfood.fixture.night","true");
        long[] changed=world.call();require(changed[4]==0&&changed[5]==3);
        changed[0]=-1;require(world.call()[0]==4294973296L);
        System.setProperty("catfood.fixture.brokenState","true");
        boolean failed=false;try{world.call();}catch(Exception expected){failed=true;}require(failed);
        System.clearProperty("catfood.fixture.brokenState");require(world.call()[5]==3);
        Object previous=player.world;player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        failed=false;try{world.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        require(new WorldQuery(client,pf,player,wf,player.world).call()[5]==3);player.world=previous;
        Effect effect=new Effect();player.effects.add(effect);
        EffectsQuery effects=new EffectsQuery(client,pf,player,wf,player.world);
        for(int revision=1;revision<=20;revision++){
            effect.duration=revision;Object[] copy=effects.call();require(((int[])((Object[])copy[0])[1])[2]==revision);
            ((int[])((Object[])copy[0])[1])[2]=-1;
        }
        ModEffect mod=new ModEffect();mod.duration=7;player.effects.clear();player.effects.add(mod);
        Object[] item=(Object[])effects.call()[0];require(item[0].equals("potion.mod")&&((int[])item[1])[2]==107);
        player.effects=new ArrayList<>();require(effects.call().length==0);
        player.effects.add(effect);effect.duration=-1;
        failed=false;try{effects.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        effect.duration=42;require(((int[])((Object[])effects.call()[0])[1])[2]==42);
        effect.readHook=()->client.player=new Player();
        failed=false;try{effects.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        effect.readHook=null;client.player=player;require(effects.call().length==1);
        client.player=new Player();failed=false;try{effects.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        System.out.println("Fresh world/effect values, replaced collections and contexts, mod methods, copied results and cached-binding recovery passed");
    }
}
