package org.lwjgl.input;
public final class Keyboard {
    public static volatile boolean fixtureHeld;
    public static int getKeyIndex(String name) {
        if(name.matches("KEY[0-9]{2,3}"))return Integer.parseInt(name.substring(3));
        if(System.getProperty("catfood.fixture.inputMode","").equals("index-error"))throw new IllegalStateException("Fixture key lookup failed");
        return name.equals("W")?17:name.equals("E")?18:name.equals("SPACE")?57:name.equals("B")?48:name.equals("RETURN")?28:name.equals("ESCAPE")?1:name.equals("BACK")?14:name.equals("TAB")?15:name.equals("F6")?64:name.equals("F7")?65:name.equals("F8")?66:name.equals("F9")?67:name.equals("A")?30:name.equals("LMENU")?56:0;
    }
    public static boolean isKeyDown(int key) {
        if(System.getProperty("catfood.fixture.inputMode","").equals("down-error"))throw new IllegalStateException("Fixture key read failed");
        return fixtureHeld || Boolean.getBoolean("catfood.fixture.heldKeys") || Boolean.getBoolean("catfood.fixture.managed") && (System.nanoTime()/100000000L)%2==1;
    }
}
