package net.minecraft.unmapped;
public class C_72103717 {
    public static String m_81044490(C_42232651 entity){
        C_42232651.fixtureTargetRead("registry");
        String mode=System.getProperty("catfood.fixture.typeMode","");
        if(mode.equals("broken"))throw new IllegalStateException("Fixture entity registry failed");
        if(entity instanceof C_40996800||mode.equals("unregistered"))return null;
        if(mode.equals("bad-name"))return "\uD800";
        return mode.equals("modded")?"catfoodtest.CustomMob":"Pig";
    }
}
