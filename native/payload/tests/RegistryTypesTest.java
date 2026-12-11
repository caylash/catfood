import catfood.runtime.v26.EntityTypes;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

public final class RegistryTypesTest {
    private static void rejected(Object block) throws Exception {
        try{EntityTypes.block(block);}catch(Exception expected){return;}
        throw new AssertionError("Invalid block registry data was accepted");
    }
    private static void entity(Object value,String expected) throws Exception {
        Object[] result=EntityTypes.entity(value);
        if(!(expected==null?result[0]==null:expected.equals(result[0]))||!value.getClass().getName().equals(result[1]))throw new AssertionError("Stale entity type");
    }
    public static void main(String[] args) throws Exception {
        Class<?> blockType=Class.forName(args[4]);Object block=blockType.getConstructor(int.class,String.class).newInstance(1,"tile.stone");
        Field field=blockType.getField(args[5]);Object original=field.get(null);
        Method register=original.getClass().getMethod("fixtureRegister",Object.class,int.class,String.class);
        if(!EntityTypes.block(block).equals("minecraft:stone"))throw new AssertionError("Initial block type");
        for(int revision=1;revision<=20;revision++){
            register.invoke(original,block,9000,"test:block_"+revision);
            if(!EntityTypes.block(block).equals("test:block_"+revision))throw new AssertionError("Stale block registry");
        }
        // The first registry overrides the lookup; the replacement is its base type.
        Object replacement=field.getType().getConstructor().newInstance();
        field.set(null,replacement);rejected(block);
        register.invoke(replacement,block,9001,"test:replacement");
        if(!EntityTypes.block(block).equals("test:replacement"))throw new AssertionError("Stale registry object");
        field.set(null,null);rejected(block);field.set(null,original);
        for(String name:new String[]{null,"","invalid",":name","test:","test:bad\u0000name"}){
            register.invoke(original,block,9000,name);rejected(block);
        }
        register.invoke(original,block,9000,"test:recovered");
        System.setProperty("catfood.fixture.typeMode","broken");rejected(block);
        System.clearProperty("catfood.fixture.typeMode");
        if(!EntityTypes.block(block).equals("test:recovered"))throw new AssertionError("Block lookup did not recover");
        Object mob=Class.forName(args[6]).getConstructor().newInstance();
        Object player=Class.forName(args[7]).getConstructor().newInstance();
        entity(mob,"Pig");entity(player,null);
        System.setProperty("catfood.fixture.typeMode","modded");entity(mob,"catfoodtest.CustomMob");entity(player,null);
        System.setProperty("catfood.fixture.typeMode","unregistered");entity(mob,null);
        System.setProperty("catfood.fixture.typeMode","broken");
        boolean failed=false;try{EntityTypes.entity(mob);}catch(Exception expected){failed=true;}
        if(!failed)throw new AssertionError("Broken entity registry was hidden");
        System.clearProperty("catfood.fixture.typeMode");entity(mob,"Pig");
        System.out.println("Block registry replacement, subclass dispatch, live entity labels and recovery passed");
    }
}
