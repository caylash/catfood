import catfood.runtime.v43.BlocksQuery;
import java.lang.reflect.Field;

public final class BlocksQueryMetadataTest {
    public Object player;
    public static class Player {public Object world;}
    private static void require(boolean value){if(!value)throw new AssertionError("Invalid block batch");}
    public static void main(String[] args) throws Exception {
        Thread.currentThread().setName(args[1]);
        BlocksQueryMetadataTest client=new BlocksQueryMetadataTest();Player player=new Player();client.player=player;
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        Field pf=BlocksQueryMetadataTest.class.getField("player"),wf=Player.class.getField("world");
        int[] positions=new int[384];
        for(int i=0;i<128;i++){positions[i*3]=i==1?999:12;positions[i*3+1]=i==0?0:63;positions[i*3+2]=-8;}
        BlocksQuery query=new BlocksQuery(client,pf,player,wf,player.world,positions,true);
        positions[0]=999; // The captured request must not retain a caller-owned coordinate array.
        Object[][] first=query.call();require(first.length==128&&first[1]==null);
        require(((int[])first[0][0])[0]==0&&first[0][2].equals("minecraft:air")&&((String[][])first[0][3]).length==0);
        require(((int[])first[2][0])[0]==1&&first[2][2].equals("minecraft:stone")&&((String[][])first[2][3]).length>0);
        ((int[])first[2][0])[0]=-1;
        ((String[][])first[2][3])[0][0]="changed";
        require(((int[])first[3][0])[0]==1&&!((String[][])first[3][3])[0][0].equals("changed"));
        require(((int[])query.call()[2][0])[0]==1&&!((String[][])query.call()[2][3])[0][0].equals("changed"));
        System.setProperty("catfood.fixture.typeMode","modded");
        require(query.call()[2][2].equals("catfoodtest:stone"));System.clearProperty("catfood.fixture.typeMode");
        System.setProperty("catfood.fixture.worldMode","unloaded");
        for(Object[] row:query.call())require(row==null);System.clearProperty("catfood.fixture.worldMode");
        System.setProperty("catfood.fixture.propertyMode","broken");
        boolean failed=false;try{query.call();}catch(Exception expected){failed=true;}require(failed);
        // The default mode must skip property mapping and serialization entirely.
        require(new BlocksQuery(client,pf,player,wf,player.world,new int[]{12,63,-8},false).call()[0][3]==null);
        System.clearProperty("catfood.fixture.propertyMode");require(query.call().length==128);
        BlocksQuery empty=new BlocksQuery(client,pf,player,wf,player.world,new int[0],false);require(empty.call().length==0);
        for(int[] bad:new int[][]{null,new int[1],new int[387]}){
            failed=false;try{new BlocksQuery(client,pf,player,wf,player.world,bad,false);}catch(IllegalArgumentException expected){failed=true;}require(failed);
        }
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        failed=false;try{empty.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        client.player=new Player();
        failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        System.out.println("Batch order, unloaded positions, air, 128 results, live registry, independent copies, optional properties, recovery and context guards passed");
    }
}
