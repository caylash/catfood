package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.*;
import java.nio.*;
import java.util.*;

public class IconFixture {
    public static String mode="";public static C_88708284 original;
    public static int renders,overlays,glints,lastCount,lastFbo,lastColor,lastDepth;
    private static Pbuffer context;private static String baseline,defaultBaseline;private static int pack,unpack,read,draw,depth,readColor,drawColor,extra;public static int program;
    public static void client(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Icon operation off client thread");}
    public static C_88708284 copy(C_88708284 value){
        client();original=value;if(mode.equals("copy-failure"))throw new IllegalStateException("Fixture copy failure");if(mode.equals("bad-copy"))return value;
        C_88708284 result=new C_88708284(value.m_47232453(),value.m_30227787());result.f_60602012=value.f_60602012;return result;
    }
    public static void record(){lastFbo=GL11.glGetInteger(0x8CA6);lastColor=EXTFramebufferObject.glGetFramebufferAttachmentParameteriEXT(0x8D40,0x8CE0,0x8CD1);lastDepth=EXTFramebufferObject.glGetFramebufferAttachmentParameteriEXT(0x8D40,0x8D00,0x8CD1);}
    private static int texture(){int id=GL11.glGenTextures();C_37925375.m_20466433(id);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,GL11.GL_LINEAR);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,GL11.GL_LINEAR);GL11.glTexImage2D(GL11.GL_TEXTURE_2D,0,GL11.GL_RGBA8,8,8,0,GL11.GL_RGBA,GL11.GL_UNSIGNED_BYTE,(ByteBuffer)null);return id;}
    private static void init()throws Exception {
        if(context!=null)return;context=new Pbuffer(32,32,new PixelFormat().withDepthBits(24).withAlphaBits(8),null,null);context.makeCurrent();
        Minecraft game=Minecraft.m_20213497();C_52359403 atlas=game.m_65924382().atlas;atlas.f_49682300=texture();
        draw=EXTFramebufferObject.glGenFramebuffersEXT();EXTFramebufferObject.glBindFramebufferEXT(0x8D40,draw);drawColor=texture();EXTFramebufferObject.glFramebufferTexture2DEXT(0x8D40,0x8CE0,GL11.GL_TEXTURE_2D,drawColor,0);depth=EXTFramebufferObject.glGenRenderbuffersEXT();EXTFramebufferObject.glBindRenderbufferEXT(0x8D41,depth);EXTFramebufferObject.glRenderbufferStorageEXT(0x8D41,GL14.GL_DEPTH_COMPONENT16,8,8);EXTFramebufferObject.glFramebufferRenderbufferEXT(0x8D40,0x8D00,0x8D41,depth);GL11.glDrawBuffer(0x8CE0);
        read=EXTFramebufferObject.glGenFramebuffersEXT();EXTFramebufferObject.glBindFramebufferEXT(0x8D40,read);readColor=texture();EXTFramebufferObject.glFramebufferTexture2DEXT(0x8D40,0x8CE0,GL11.GL_TEXTURE_2D,readColor,0);GL11.glReadBuffer(0x8CE0);GL30.glBindFramebuffer(0x8CA9,draw);
        C_37925375.m_20466433(atlas.f_49682300);C_37925375.m_33736929();GL11.glMatrixMode(GL11.GL_TEXTURE);GL11.glLoadIdentity();GL11.glScalef(2,3,1);
        C_37925375.m_79158255(GL13.GL_TEXTURE1);extra=texture();C_37925375.m_33736929();GL11.glMatrixMode(GL11.GL_TEXTURE);GL11.glLoadIdentity();GL11.glTranslatef(.25f,.5f,0);
        GL11.glMatrixMode(GL11.GL_PROJECTION);GL11.glLoadIdentity();GL11.glOrtho(-4,9,-5,12,-30,30);GL11.glMatrixMode(GL11.GL_MODELVIEW);GL11.glLoadIdentity();GL11.glTranslatef(7,3,2);GL11.glMatrixMode(GL11.GL_TEXTURE);
        C_37925375.m_65692258();C_37925375.m_94088189();C_37925375.m_62426402();C_37925375.fog.set(true);C_37925375.m_94091499(false);C_37925375.m_85656715(GL11.GL_GREATER);C_37925375.m_61633217(true,false,true,false);C_37925375.m_64365553(.2f,.3f,.4f,.5f);C_37925375.m_50954362(.7f,.6f,.5f,.4f);
        GL11.glViewport(3,4,11,9);GL11.glEnable(GL11.GL_SCISSOR_TEST);GL11.glScissor(1,2,3,4);GL11.glPixelStorei(GL11.GL_PACK_ALIGNMENT,8);GL11.glPixelStorei(GL11.GL_PACK_ROW_LENGTH,7);GL11.glPixelStorei(GL11.GL_PACK_SKIP_ROWS,2);GL11.glPixelStorei(GL11.GL_PACK_SKIP_PIXELS,1);
        pack=GL15.glGenBuffers();unpack=GL15.glGenBuffers();GL15.glBindBuffer(0x88EB,pack);GL15.glBufferData(0x88EB,4096,GL15.GL_STREAM_READ);GL15.glBindBuffer(0x88EC,unpack);GL15.glBufferData(0x88EC,4096,GL15.GL_STREAM_DRAW);
        baseline=defaultBaseline=audit();if(GL11.glGetError()!=GL11.GL_NO_ERROR)throw new IllegalStateException("Fixture initial GL error");
    }
    private static String matrix(int mode,int name){GL11.glMatrixMode(mode);FloatBuffer values=BufferUtils.createFloatBuffer(16);GL11.glGetFloat(name,values);float[] copy=new float[16];values.get(copy);return Arrays.toString(copy);}
    private static String audit(){
        int active=GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE),mode=GL11.glGetInteger(GL11.GL_MATRIX_MODE);StringBuilder out=new StringBuilder(C_37925375.audit());
        for(int name:new int[]{0x8CA6,0x8CAA,0x8CA7,0x88ED,0x88EF,GL20.GL_CURRENT_PROGRAM,GL11.GL_MATRIX_MODE,GL13.GL_ACTIVE_TEXTURE,GL11.GL_PACK_ALIGNMENT,GL11.GL_PACK_ROW_LENGTH,GL11.GL_PACK_SKIP_ROWS,GL11.GL_PACK_SKIP_PIXELS,GL11.GL_PROJECTION_STACK_DEPTH,GL11.GL_MODELVIEW_STACK_DEPTH,GL11.GL_ATTRIB_STACK_DEPTH,GL11.GL_CLIENT_ATTRIB_STACK_DEPTH,GL11.GL_DEPTH_FUNC,GL11.GL_DRAW_BUFFER,GL11.GL_READ_BUFFER})out.append('|').append(GL11.glGetInteger(name));
        for(int name:new int[]{GL11.GL_VIEWPORT,GL11.GL_SCISSOR_BOX}){IntBuffer v=BufferUtils.createIntBuffer(16);GL11.glGetInteger(name,v);for(int i=0;i<4;i++)out.append(':').append(v.get(i));}
        for(int name:new int[]{GL11.GL_SCISSOR_TEST,GL11.GL_ALPHA_TEST,GL11.GL_DEPTH_TEST,GL11.GL_BLEND,GL11.GL_LIGHTING,GL11.GL_FOG})out.append('|').append(GL11.glIsEnabled(name));
        for(int name:new int[]{GL11.GL_CURRENT_COLOR,GL11.GL_COLOR_CLEAR_VALUE}){FloatBuffer v=BufferUtils.createFloatBuffer(16);GL11.glGetFloat(name,v);for(int i=0;i<4;i++)out.append(':').append(v.get(i));}
        out.append(matrix(GL11.GL_PROJECTION,GL11.GL_PROJECTION_MATRIX)).append(matrix(GL11.GL_MODELVIEW,GL11.GL_MODELVIEW_MATRIX));
        for(int i=0;i<8;i++){GL13.glActiveTexture(GL13.GL_TEXTURE0+i);out.append('|').append(GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D)).append('|').append(GL11.glIsEnabled(GL11.GL_TEXTURE_2D)).append('|').append(GL11.glGetInteger(GL11.GL_TEXTURE_STACK_DEPTH)).append(matrix(GL11.GL_TEXTURE,GL11.GL_TEXTURE_MATRIX));}
        GL13.glActiveTexture(active);GL11.glMatrixMode(mode);C_52359403 atlas=Minecraft.m_20213497().m_65924382().atlas;out.append('|').append(atlas.f_79480756).append(atlas.f_72619256).append(atlas.f_73589103).append(atlas.f_85423224).append('|').append(Minecraft.m_20213497().m_84598725().f_33518325);return out.toString();
    }
    private static void verify(){
        String current=audit();if(!current.equals(baseline))throw new IllegalStateException("Graphics state changed\nBefore "+baseline+"\nAfter "+current);
        if(GL11.glGetError()!=GL11.GL_NO_ERROR)throw new IllegalStateException("Icon query introduced a GL error");
        if(lastFbo!=0&&(EXTFramebufferObject.glIsFramebufferEXT(lastFbo)||EXTFramebufferObject.glIsRenderbufferEXT(lastDepth)||GL11.glIsTexture(lastColor)))throw new IllegalStateException("Item framebuffer leaked");
    }
    public static String commandInlineVerify(){client();verify();return "clean";}
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            client();if(line.equals("init")){init();return "ready";}
            if(line.equals("verify")){verify();return "clean";}
            if(line.equals("counts"))return renders+" "+overlays+" "+glints+" "+lastCount;
            if(line.startsWith("pixels:")){
                String[] parts=line.split(":");Class<?> query=Class.forName("catfood.runtime.v54.ItemIconQuery");Object task=query.getConstructor(Object.class,int.class,int.class,int.class,boolean.class,boolean.class).newInstance(game,Integer.parseInt(parts[2]),Integer.parseInt(parts[3]),Integer.parseInt(parts[1]),Boolean.parseBoolean(parts[4]),Boolean.parseBoolean(parts[5]));
                Object[] result=(Object[])((java.util.concurrent.Callable<?>)task).call();java.awt.image.BufferedImage image=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream((byte[])result[1]));int n=image.getWidth();String pixels=n+"x"+image.getHeight();for(int[] p:new int[][]{{0,0},{n/4,n/4},{n/4,3*n/4},{n/2,n/2},{4*n/5,n/6},{n/3,4*n/5}})pixels+=" "+String.format("%08x",image.getRGB(p[0],p[1]));verify();return pixels;
            }
            if(!line.startsWith("mode:"))throw new IllegalArgumentException(line);mode=line.substring(5);renders=overlays=glints=lastCount=0;lastFbo=lastColor=lastDepth=0;System.setProperty("catfood.fixture.itemMode",mode.equals("modded")?"modded":"");
            if(program!=0){GL20.glUseProgram(0);GL20.glDeleteProgram(program);program=0;}baseline=defaultBaseline;
            if(mode.equals("shader")||mode.equals("shader-change")){
                int vertex=GL20.glCreateShader(GL20.GL_VERTEX_SHADER),fragment=GL20.glCreateShader(GL20.GL_FRAGMENT_SHADER);GL20.glShaderSource(vertex,"void main(){gl_Position=gl_ModelViewProjectionMatrix*gl_Vertex;}");GL20.glShaderSource(fragment,"void main(){gl_FragColor=vec4(1.0);}");GL20.glCompileShader(vertex);GL20.glCompileShader(fragment);program=GL20.glCreateProgram();GL20.glAttachShader(program,vertex);GL20.glAttachShader(program,fragment);GL20.glLinkProgram(program);GL20.glDeleteShader(vertex);GL20.glDeleteShader(fragment);if(GL20.glGetProgrami(program,GL20.GL_LINK_STATUS)==0)throw new IllegalStateException("Fixture shader link failed");if(mode.equals("shader")){GL20.glUseProgram(program);baseline=audit();}
            }
            game.f_28396371=new C_57778754();if(mode.equals("menu"))game.f_28396371=null;
            else if(mode.equals("zero-count"))game.f_28396371.f_29439708.f_35249023[0].f_60602012=0;
            else if(mode.equals("negative-count"))game.f_28396371.f_29439708.f_35249023[0].f_60602012=-1;
            else if(mode.equals("bad-main"))game.f_28396371.f_29439708.f_35249023=new C_88708284[35];
            else if(mode.equals("no-inventory"))game.f_28396371.f_29439708=null;
            else if(mode.equals("bad-container"))game.f_28396371.f_25936683.f_84566804.add(game.f_28396371.f_25936683.f_84566804.get(0));
            else if(mode.equals("no-container"))game.f_28396371.f_25936683=null;
            game.f_26407825=game.f_28396371==null?null:game.f_28396371.f_94306729;
            return "mode "+mode;
        }).get();
    }
}
