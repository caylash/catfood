package catfood.runtime.v43;
import catfood.runtime.v35.BlockQuery;
import java.lang.reflect.Field;
import java.util.concurrent.Callable;

/** Runs the existing block copier repeatedly inside one scheduled client task. */
public final class BlocksQuery implements Callable<Object[][]> {
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final BlockQuery[] queries;
    public BlocksQuery(Object client,Field playerField,Object player,Field worldField,Object world,int[] coordinates,boolean includeProperties){
        if(coordinates==null||coordinates.length%3!=0||coordinates.length>384)throw new IllegalArgumentException("Expected at most 128 block positions");
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;
        playerField.setAccessible(true);worldField.setAccessible(true);
        queries=new BlockQuery[coordinates.length/3];
        for(int i=0;i<queries.length;i++)queries[i]=new BlockQuery(client,playerField,player,worldField,world,coordinates[i*3],coordinates[i*3+1],coordinates[i*3+2],includeProperties);
    }
    private void checkContext() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed during the block batch");
    }
    public Object[][] call() throws Exception {
        checkContext();
        Object[][] result=new Object[queries.length][];
        for(int i=0;i<queries.length;i++)result[i]=queries[i].call();
        checkContext();return result;
    }
}
