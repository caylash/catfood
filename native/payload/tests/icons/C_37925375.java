package net.minecraft.unmapped;
import org.lwjgl.opengl.*;
public class C_37925375 {
    public static class Flag {public boolean enabled;public final int cap;public Flag(int cap){this.cap=cap;}public void set(boolean value){if(enabled!=value){enabled=value;if(value)GL11.glEnable(cap);else GL11.glDisable(cap);}}}
    public static class Texture {public int id;public Flag enabled=new Flag(GL11.GL_TEXTURE_2D);}
    public static class Color {public float r=1,g=1,b=1,a=1;}
    public static Flag lighting=new Flag(GL11.GL_LIGHTING),alpha=new Flag(GL11.GL_ALPHA_TEST),blend=new Flag(GL11.GL_BLEND),depth=new Flag(GL11.GL_DEPTH_TEST),fog=new Flag(GL11.GL_FOG);
    public static Texture[] textures=new Texture[8];static{for(int i=0;i<8;i++)textures[i]=new Texture();}
    public static Color current=new Color(),clear=new Color();public static int active,depthFunction=GL11.GL_LESS;public static boolean depthWrite=true,red=true,green=true,blue=true,opacity=true;
    public static void m_79158255(int unit){int index=unit-GL13.GL_TEXTURE0;if(index!=active){active=index;GL13.glActiveTexture(unit);}}
    public static void m_20466433(int id){if(textures[active].id!=id){textures[active].id=id;GL11.glBindTexture(GL11.GL_TEXTURE_2D,id);}}
    public static void m_33736929(){textures[active].enabled.set(true);}public static void m_52015173(){disableTexture();}public static void disableTexture(){textures[active].enabled.set(false);}
    public static void m_65692258(){alpha.set(true);}public static void m_94088189(){blend.set(true);}public static void m_62426402(){depth.set(true);}
    public static void m_31619385(){fog.set(false);}public static void m_04437956(){lighting.set(false);}
    public static void m_64365553(float r,float g,float b,float a){current.r=r;current.g=g;current.b=b;current.a=a;GL11.glColor4f(r,g,b,a);}
    public static void m_50954362(float r,float g,float b,float a){clear.r=r;clear.g=g;clear.b=b;clear.a=a;GL11.glClearColor(r,g,b,a);}
    public static void m_94091499(boolean enabled){depthWrite=enabled;GL11.glDepthMask(enabled);}public static void m_85656715(int mode){depthFunction=mode;GL11.glDepthFunc(mode);}
    public static void m_61633217(boolean r,boolean g,boolean b,boolean a){red=r;green=g;blue=b;opacity=a;GL11.glColorMask(r,g,b,a);}
    public static void m_65380947(int func,float ref){GL11.glAlphaFunc(func,ref);}
    public static void m_55656894(int sr,int dr,int sa,int da){GL14.glBlendFuncSeparate(sr,dr,sa,da);}
    public static String audit(){StringBuilder out=new StringBuilder();out.append(active).append(',').append(depthFunction).append(',').append(depthWrite).append(',').append(red).append(green).append(blue).append(opacity).append(',').append(lighting.enabled).append(alpha.enabled).append(blend.enabled).append(depth.enabled).append(fog.enabled);for(Texture t:textures)out.append(',').append(t.id).append(':').append(t.enabled.enabled);for(Color c:new Color[]{current,clear})out.append(',').append(c.r).append(':').append(c.g).append(':').append(c.b).append(':').append(c.a);return out.toString();}
}
