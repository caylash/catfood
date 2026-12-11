import catfood.runtime.v25.ItemData;
import catfood.runtime.v25.ItemIdentity;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/** Checks that cached mapping members never become cached game data. */
public final class RegistryIdentityTest {
    private static void check(Object[] identity,int id,String name){
        if(!identity[0].equals(id)||!identity[1].equals(name))throw new AssertionError("Stale item identity");
    }
    private static void rejected(Object stack) throws Exception {
        try{ItemIdentity.read(stack);}catch(Exception expected){return;}
        throw new AssertionError("Invalid registry data was accepted");
    }
    public static void main(String[] args) throws Exception {
        Class<?> stackType=Class.forName(args[0]),itemType=Class.forName(args[2]);
        Object stack=stackType.getConstructor().newInstance(),item=stackType.getMethod(args[1]).invoke(stack);
        Field field=itemType.getField(args[3]);Object original=field.get(null);
        Method register=original.getClass().getMethod("fixtureRegister",Object.class,int.class,String.class);
        Object[] first=ItemIdentity.read(stack);check(first,264,"minecraft:diamond");
        for(int revision=1;revision<=20;revision++){
            register.invoke(original,item,12000+revision,"test:revision_"+revision);
            check(ItemIdentity.read(stack),12000+revision,"test:revision_"+revision);
            check((Object[])ItemData.read(stack)[2],12000+revision,"test:revision_"+revision);
        }
        check(first,264,"minecraft:diamond");
        Object replacement=original.getClass().getConstructor().newInstance();
        field.set(null,replacement);
        rejected(stack);
        register.invoke(replacement,item,Integer.MAX_VALUE,"test:replacement");
        check(ItemIdentity.read(stack),Integer.MAX_VALUE,"test:replacement");
        field.set(null,null);rejected(stack);field.set(null,original);
        check(ItemIdentity.read(stack),12020,"test:revision_20");
        for(String name:new String[]{null,"invalid","test:","test:bad\u0000name"}){
            register.invoke(original,item,12000,name);rejected(stack);
        }
        register.invoke(original,item,-1,"test:negative");rejected(stack);
        register.invoke(original,item,12001,"test:recovered");check(ItemIdentity.read(stack),12001,"test:recovered");
        System.setProperty("catfood.fixture.itemMode","modded");
        Object modded=Class.forName(args[0]+"$Shadow").getConstructor(boolean.class,int.class).newInstance(true,99);
        Object[] copied=ItemData.read(modded);check((Object[])copied[2],12001,"catfoodtest:custom_tool");
        if(((int[])copied[1])[0]!=1||((int[])copied[1])[1]!=99)throw new AssertionError("Stack data or shadowed field was cached");
        check(ItemIdentity.read(stack),12001,"test:recovered");
        System.out.println("Live registry replacement/updates, copy isolation, mod subclasses, bounds and recovery passed");
    }
}
