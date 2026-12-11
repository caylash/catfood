import catfood.runtime.v36.TargetBlockQuery;
import java.lang.reflect.Field;

public final class TargetBlockMetadataTest {
    public Object player;
    public static class Player {
        public Object world=new Object(),hit;
        public Runnable onRay;
        public Object rayTrace(double distance,float partial){
            if(distance!=5||partial!=1)throw new AssertionError("Changed ray arguments");
            if(onRay!=null)onRay.run();return hit;
        }
    }
    private static void require(boolean value){if(!value)throw new AssertionError("Invalid target copy");}
    public static void main(String[] args) throws Exception {
        Thread.currentThread().setName(args[2]);
        TargetBlockMetadataTest client=new TargetBlockMetadataTest();Player player=new Player();client.player=player;
        Class<?> hit=Class.forName(args[0]),pos=Class.forName(args[1]);
        Object position=pos.getConstructor(int.class,int.class,int.class).newInstance(12,63,-8);
        player.hit=hit.getConstructor(String.class,pos).newInstance("BLOCK",position);
        Field pf=TargetBlockMetadataTest.class.getField("player"),wf=Player.class.getField("world");
        TargetBlockQuery query=new TargetBlockQuery(client,pf,player,wf,player.world,5);
        int[] first=query.call();require(first.length==3&&first[0]==12&&first[1]==63&&first[2]==-8);
        first[0]=100;require(query.call()[0]==12);
        for(String kind:new String[]{"MISS","ENTITY"}){player.hit=hit.getConstructor(String.class,pos).newInstance(kind,position);require(query.call().length==0);}
        player.hit=null;require(query.call().length==0);
        player.hit=hit.getConstructor(String.class,pos).newInstance("BLOCK",null);
        boolean failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        player.hit=hit.getConstructor(String.class,pos).newInstance("BLOCK",position);
        player.onRay=()->player.world=new Object();
        failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        player.onRay=null;query=new TargetBlockQuery(client,pf,player,wf,player.world,5);require(query.call()[0]==12);
        player.onRay=()->client.player=new Player();
        failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        System.out.println("Copied target coordinates, miss/entity/null hits, fresh results and context changes inside ray callbacks passed");
    }
}
