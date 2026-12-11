import catfood.runtime.v44.TargetEntityQuery;
import java.lang.reflect.Field;

public final class TargetEntityMetadataTest {
    public Object player,objectMouseOver;
    private static void require(boolean value){if(!value)throw new AssertionError("Invalid entity target copy");}
    public static void main(String[] args) throws Exception {
        Thread.currentThread().setName(args[7]);
        TargetEntityMetadataTest client=new TargetEntityMetadataTest();
        Class<?> entity=Class.forName(args[0]),world=Class.forName(args[1]),hit=Class.forName(args[2]),pos=Class.forName(args[3]);
        Field wf=entity.getField(args[4]),hitEntity=hit.getField(args[5]),z=entity.getField(args[6]);
        Object player=entity.newInstance(),target=entity.newInstance(),level=world.getConstructor(boolean.class).newInstance(false);
        client.player=player;wf.set(player,level);wf.set(target,level);z.setDouble(target,-17.25);
        client.objectMouseOver=hit.getConstructor(String.class,pos).newInstance("ENTITY",null);hitEntity.set(client.objectMouseOver,target);
        TargetEntityQuery query=new TargetEntityQuery(client,TargetEntityMetadataTest.class.getField("player"),player,wf,level);
        Object[] first=query.call();require(first[0].equals("Fixture entity")&&((double[])first[1])[4]==10);
        ((double[])first[1])[1]=100;((Object[])first[2])[0]="changed";
        require(((double[])query.call()[1])[1]==12.5&&!((Object[])query.call()[2])[0].equals("changed"));
        z.setDouble(target,-27.25);require(((double[])query.call()[1])[4]==20);
        System.setProperty("catfood.fixture.typeMode","modded");require(((Object[])query.call()[2])[0].equals("catfoodtest.CustomMob"));System.clearProperty("catfood.fixture.typeMode");
        Object shadow=Class.forName(args[0]+"$Shadow").newInstance();wf.set(shadow,level);z.setDouble(shadow,-17.25);hitEntity.set(client.objectMouseOver,shadow);
        Object[] mod=query.call();require(mod[0].equals("Shadow entity")&&((double[])mod[1])[1]==12.5&&((double[])mod[1])[4]==10&&((String)((Object[])mod[2])[1]).endsWith("$Shadow"));
        hitEntity.set(client.objectMouseOver,target);
        System.setProperty("catfood.fixture.targetMode","broken");boolean failed=false;try{query.call();}catch(Exception expected){failed=true;}require(failed);
        System.clearProperty("catfood.fixture.targetMode");require(query.call()!=null);
        Object captured=client.objectMouseOver;client.objectMouseOver=null;require(query.call()==null);
        client.objectMouseOver=hit.getConstructor(String.class,pos).newInstance("BLOCK",null);require(query.call()==null);
        client.objectMouseOver=captured;wf.set(target,world.getConstructor(boolean.class).newInstance(false));require(query.call()==null);wf.set(target,level);
        wf.set(player,world.getConstructor(boolean.class).newInstance(false));failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);wf.set(player,level);
        client.player=entity.newInstance();failed=false;try{query.call();}catch(IllegalStateException expected){failed=true;}require(failed);
        System.out.println("Fresh entity target values, virtual mod methods, canonical fields, live type labels, isolated copies, recovery and replaced contexts passed");
    }
}
