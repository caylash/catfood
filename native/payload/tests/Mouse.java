package org.lwjgl.input;

public final class Mouse {
    public static int getX(){return 320;}
    public static int getY(){return 180;}
    public static boolean isButtonDown(int button){
        if(Boolean.getBoolean("catfood.fixture.brokenMouse"))throw new IllegalStateException("Fixture mouse failed \uD83D\uDC08");
        return button==2&&(Boolean.getBoolean("catfood.fixture.heldMouse")||Boolean.getBoolean("catfood.fixture.managed")&&(System.nanoTime()/100000000L)%2==1);
    }
}
