import catfood.runtime.v38.EnvironmentQuery;
import java.lang.reflect.Field;

public final class EnvironmentMetadataTest {
    public Object player;
    public static class Player {public Object world;}
    private static void require(boolean value){if(!value)throw new AssertionError("Invalid environment copy");}
    public static void main(String[] args) throws Exception {
        Thread.currentThread().setName(args[1]);
        EnvironmentMetadataTest client=new EnvironmentMetadataTest();Player player=new Player();client.player=player;
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        Field pf=EnvironmentMetadataTest.class.getField("player"),wf=Player.class.getField("world");
        EnvironmentQuery biome=new EnvironmentQuery(client,pf,player,wf,player.world,12,64,-8,false);
        EnvironmentQuery light=new EnvironmentQuery(client,pf,player,wf,player.world,12,64,-8,true);
        Object[] first=biome.call();require(((int[])first[0])[0]==1&&first[1].equals("Plains \uD83C\uDF3F")&&Math.abs(((double[])first[2])[0]-.8)<.000001&&((int[])light.call()[0])[0]==15);
        ((int[])first[0])[0]=0;((double[])first[2])[0]=-1;
        require(((int[])biome.call()[0])[0]==1&&((double[])biome.call()[2])[0]>0);
        System.setProperty("catfood.fixture.zeroState","true");
        Object[] zero=biome.call();require(((int[])zero[0])[0]==0&&((double[])zero[2])[0]==0&&((int[])light.call()[0])[0]==0);
        System.clearProperty("catfood.fixture.zeroState");require(((int[])biome.call()[0])[0]==1);
        System.setProperty("catfood.fixture.environmentMode","broken");boolean failed=false;try{biome.call();}catch(Exception expected){failed=true;}require(failed);
        System.clearProperty("catfood.fixture.environmentMode");require(((int[])light.call()[0])[0]==15);
        System.setProperty("catfood.fixture.worldMode","unloaded");require(biome.call()==null&&light.call()==null);
        System.clearProperty("catfood.fixture.worldMode");require(biome.call()!=null);
        player.world=Class.forName(args[0]).getConstructor(boolean.class).newInstance(false);
        failed=false;try{biome.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        require(new EnvironmentQuery(client,pf,player,wf,player.world,12,64,-8,false).call()!=null);
        System.out.println("Fresh copied biome/light values, zero state, unloaded terrain, metadata recovery and replaced-world guards passed");
    }
}
