package net.minecraft.unmapped;

public class C_93577926 {
    private static final java.nio.FloatBuffer f_67310505=java.nio.FloatBuffer.wrap(new float[]{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1});
    private static final java.nio.FloatBuffer f_04121695=java.nio.FloatBuffer.wrap(new float[]{1,0,0,0,0,1,0,0,0,0,-1.002f,-1,0,0,-.2002f,0});
    private static final java.nio.IntBuffer f_19076117=java.nio.IntBuffer.wrap(new int[]{0,0,800,600});
    static {
        String mode=System.getProperty("catfood.fixture.projectionMode","");
        if(mode.equals("viewport"))f_19076117.put(0,4);
        if(mode.equals("zero"))f_19076117.put(2,0);
        if(mode.equals("buffer"))f_67310505.limit(8);
        if(mode.equals("matrix"))f_04121695.put(0,Float.NaN);
    }
}
