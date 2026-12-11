import catfood.runtime.v35.BlockQuery;
import java.lang.reflect.Field;

public final class BlockQueryMetadataTest {
    public Object player;
    public static class Player {public Object world;}
    private static void require(boolean value){if(!value)throw new AssertionError("Invalid block copy");}
    public static void main(String[] args) throws Exception {
        Thread.currentThread().setName(args[1]);
        BlockQueryMetadataTest client=new BlockQueryMetadataTest();Player player=new Player();client.player=player;
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        Field pf=BlockQueryMetadataTest.class.getField("player"),wf=Player.class.getField("world");
        BlockQuery query=new BlockQuery(client,pf,player,wf,player.world,12,63,-8,false);
        Object[] first=query.call();require(((int[])first[0])[0]==1&&((int[])first[0])[1]==3&&first[1].equals("tile.stone")&&first[2].equals("minecraft:stone")&&first[3]==null);
        ((int[])first[0])[0]=0;require(((int[])query.call()[0])[0]==1);
        System.setProperty("catfood.fixture.typeMode","modded");
        Object[] mod=query.call();require(((int[])mod[0])[0]==9000&&mod[2].equals("catfoodtest:stone"));
        System.clearProperty("catfood.fixture.typeMode");
        System.setProperty("catfood.fixture.worldMode","unloaded");require(query.call()==null);
        System.clearProperty("catfood.fixture.worldMode");require(((int[])query.call()[0])[0]==1);
        System.setProperty("catfood.fixture.worldMode","bad-meta");boolean failed=false;try{query.call();}catch(Exception expected){failed=true;}require(failed);
        System.clearProperty("catfood.fixture.worldMode");require(((int[])query.call()[0])[1]==3);
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        require(new BlockQuery(client,pf,player,wf,player.world,12,63,-8,false).call()[2].equals("minecraft:stone"));
        System.out.println("Copied block details, live mod registry IDs, unloaded terrain, metadata recovery and replaced worlds passed");
    }
}
