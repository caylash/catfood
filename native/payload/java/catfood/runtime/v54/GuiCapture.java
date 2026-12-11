package catfood.runtime.v54;
import java.lang.reflect.*;
import java.nio.*;
import java.util.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.*;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.*;

/** One guarded offscreen capture path shared by item and font rendering. */
public final class GuiCapture {
    private static Class<?> stateType;private static Method activeTexture;
    private static synchronized void prepare(ClassLoader loader)throws Exception {
        if(stateType!=null)return;
        Class<?> next=type(loader,"net.minecraft.client.renderer.GlStateManager","bfl","net.minecraft.unmapped.C_37925375");
        activeTexture=method(next,"setActiveTexture","g","m_79158255",int.class);stateType=next;
    }
    public static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    public static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    public static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args)throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static final Map<String,Method> states=new HashMap<String,Method>();
    private static void state(String named,String vanilla,String one,Class<?>[] types,Object... args)throws Exception {
        Method m=states.get(named);if(m==null){m=method(stateType,named,vanilla,one,types);states.put(named,m);}m.invoke(null,args);
    }
    private static void state(String named,String vanilla,String one)throws Exception {state(named,vanilla,one,new Class<?>[0]);}
    private static void cache(Object owner,Class<?> type,List<Object[]> rows,Set<Object> visited)throws Exception {
        if(owner!=null&&!visited.add(owner))return;if(rows.size()>2048||visited.size()>256)throw new IllegalStateException("Unsupported graphics cache");
        for(Field f:type.getDeclaredFields()){
            if(owner==null?!Modifier.isStatic(f.getModifiers()):Modifier.isStatic(f.getModifiers()))continue;f.setAccessible(true);Object value=f.get(owner);
            if(f.getType().isPrimitive()){if(!Modifier.isFinal(f.getModifiers()))rows.add(new Object[]{f,owner,value});}
            else if(value!=null&&value.getClass().isArray()&&!value.getClass().getComponentType().isPrimitive()){
                int n=Array.getLength(value);if(n>32)throw new IllegalStateException("Unsupported graphics cache array");for(int i=0;i<n;i++){Object child=Array.get(value,i);if(child!=null&&child.getClass().getName().startsWith(stateType.getName()+"$"))cache(child,child.getClass(),rows,visited);}
            }else if(value!=null&&value.getClass().getName().startsWith(stateType.getName()+"$"))cache(value,value.getClass(),rows,visited);
        }
    }
    private static FloatBuffer matrix(int mode,int value){GL11.glMatrixMode(mode);FloatBuffer b=BufferUtils.createFloatBuffer(16);GL11.glGetFloat(value,b);return b;}
    private static void restoreMatrix(int mode,int depthName,int depth,FloatBuffer value){GL11.glMatrixMode(mode);int current=GL11.glGetInteger(depthName);while(current>depth){GL11.glPopMatrix();current--;}while(current<depth){GL11.glPushMatrix();current++;}value.rewind();GL11.glLoadMatrix(value);}
    public static byte[] capture(Object client,double logicalWidth,double logicalHeight,int pixelWidth,int pixelHeight,Object[] targets,Method[] painters,Object[][] arguments,int[] savedTextures)throws Exception {
        if(pixelWidth<1||pixelWidth>2048||pixelHeight<1||pixelHeight>512||(long)pixelWidth*pixelHeight>131072)throw new IllegalStateException("GUI image exceeds 2048 pixels wide / 131072 pixels total");
        prepare(client.getClass().getClassLoader());
        ContextCapabilities caps=GLContext.getCapabilities();if(!caps.OpenGL15||!caps.GL_EXT_framebuffer_object)throw new IllegalStateException("GUI capture requires OpenGL 1.5 and EXT framebuffer support");
        if(caps.OpenGL20&&GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM)!=0)throw new IllegalStateException("GUI capture requires an idle shader program");
        if(GL11.glGetInteger(GL11.GL_ATTRIB_STACK_DEPTH)>=GL11.glGetInteger(GL11.GL_MAX_ATTRIB_STACK_DEPTH)||GL11.glGetInteger(GL11.GL_CLIENT_ATTRIB_STACK_DEPTH)>=GL11.glGetInteger(GL11.GL_MAX_CLIENT_ATTRIB_STACK_DEPTH))throw new IllegalStateException("Graphics attribute stack unavailable");
        List<Object[]> caches=new ArrayList<Object[]>();cache(null,stateType,caches,Collections.newSetFromMap(new IdentityHashMap<Object,Boolean>()));
        int oldMode=GL11.glGetInteger(GL11.GL_MATRIX_MODE),oldActive=GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE),oldFramebuffer=GL11.glGetInteger(0x8CA6),oldRead=caps.OpenGL30||caps.GL_EXT_framebuffer_blit?GL11.glGetInteger(0x8CAA):oldFramebuffer,oldRenderbuffer=GL11.glGetInteger(0x8CA7);
        boolean pbo=caps.OpenGL21||caps.GL_ARB_pixel_buffer_object;int packBuffer=pbo?GL11.glGetInteger(0x88ED):0,unpackBuffer=pbo?GL11.glGetInteger(0x88EF):0;
        int projectionDepth=GL11.glGetInteger(GL11.GL_PROJECTION_STACK_DEPTH),modelDepth=GL11.glGetInteger(GL11.GL_MODELVIEW_STACK_DEPTH),units=Math.min(8,GL11.glGetInteger(GL13.GL_MAX_TEXTURE_UNITS));
        FloatBuffer projection=null,model=null;FloatBuffer[] textures=new FloatBuffer[units];int[] depths=new int[units];
        try{projection=matrix(GL11.GL_PROJECTION,GL11.GL_PROJECTION_MATRIX);model=matrix(GL11.GL_MODELVIEW,GL11.GL_MODELVIEW_MATRIX);for(int i=0;i<units;i++){GL13.glActiveTexture(GL13.GL_TEXTURE0+i);depths[i]=GL11.glGetInteger(GL11.GL_TEXTURE_STACK_DEPTH);textures[i]=matrix(GL11.GL_TEXTURE,GL11.GL_TEXTURE_MATRIX);}}finally{GL13.glActiveTexture(oldActive);GL11.glMatrixMode(oldMode);}
        int fb=0,depth=0,color=0,saved=0;int[] minFilters=new int[savedTextures.length],magFilters=new int[savedTextures.length];GL11.glPushAttrib(GL11.GL_ALL_ATTRIB_BITS);GL11.glPushClientAttrib(GL11.GL_ALL_CLIENT_ATTRIB_BITS);
        try {
            activeTexture.invoke(null,GL13.GL_TEXTURE0);for(int i=0;i<savedTextures.length;i++){state("bindTexture","i","m_20466433",new Class<?>[]{int.class},savedTextures[i]);minFilters[i]=GL11.glGetTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER);magFilters[i]=GL11.glGetTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER);saved++;}
            fb=EXTFramebufferObject.glGenFramebuffersEXT();depth=EXTFramebufferObject.glGenRenderbuffersEXT();color=GL11.glGenTextures();if(fb==0||depth==0||color==0)throw new IllegalStateException("Could not allocate item framebuffer");
            state("bindTexture","i","m_20466433",new Class<?>[]{int.class},color);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,GL11.GL_NEAREST);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,GL11.GL_NEAREST);
            if(unpackBuffer!=0)GL15.glBindBuffer(0x88EC,0);GL11.glTexImage2D(GL11.GL_TEXTURE_2D,0,GL11.GL_RGBA8,pixelWidth,pixelHeight,0,GL11.GL_RGBA,GL11.GL_UNSIGNED_BYTE,(ByteBuffer)null);
            EXTFramebufferObject.glBindFramebufferEXT(0x8D40,fb);EXTFramebufferObject.glFramebufferTexture2DEXT(0x8D40,0x8CE0,GL11.GL_TEXTURE_2D,color,0);EXTFramebufferObject.glBindRenderbufferEXT(0x8D41,depth);EXTFramebufferObject.glRenderbufferStorageEXT(0x8D41,GL14.GL_DEPTH_COMPONENT16,pixelWidth,pixelHeight);EXTFramebufferObject.glFramebufferRenderbufferEXT(0x8D40,0x8D00,0x8D41,depth);
            if(EXTFramebufferObject.glCheckFramebufferStatusEXT(0x8D40)!=0x8CD5)throw new IllegalStateException("Incomplete GUI framebuffer");GL11.glDrawBuffer(0x8CE0);GL11.glReadBuffer(0x8CE0);GL11.glViewport(0,0,pixelWidth,pixelHeight);GL11.glDisable(GL11.GL_SCISSOR_TEST);
            state("colorMask","a","m_61633217",new Class<?>[]{boolean.class,boolean.class,boolean.class,boolean.class},true,true,true,true);state("depthMask","a","m_94091499",new Class<?>[]{boolean.class},true);state("clearColor","a","m_50954362",new Class<?>[]{float.class,float.class,float.class,float.class},0f,0f,0f,0f);GL11.glClearDepth(1);GL11.glClear(GL11.GL_COLOR_BUFFER_BIT|GL11.GL_DEPTH_BUFFER_BIT);
            for(int i=1;i<units;i++){activeTexture.invoke(null,GL13.GL_TEXTURE0+i);state("disableTexture2D","x","m_52015173");}activeTexture.invoke(null,GL13.GL_TEXTURE0);GL11.glTexEnvi(GL11.GL_TEXTURE_ENV,GL11.GL_TEXTURE_ENV_MODE,GL11.GL_MODULATE);GL11.glDisable(GL11.GL_STENCIL_TEST);GL11.glDisable(GL11.GL_COLOR_LOGIC_OP);GL11.glDisable(GL11.GL_DITHER);GL11.glFrontFace(GL11.GL_CCW);GL11.glPolygonMode(GL11.GL_FRONT_AND_BACK,GL11.GL_FILL);
            state("enableTexture2D","w","m_33736929");state("enableAlpha","d","m_65692258");state("enableBlend","l","m_94088189");state("enableDepth","j","m_62426402");state("disableFog","n","m_31619385");state("color","c","m_64365553",new Class<?>[]{float.class,float.class,float.class,float.class},1f,1f,1f,1f);state("depthFunc","c","m_85656715",new Class<?>[]{int.class},GL11.GL_LEQUAL);
            state("disableLighting","f","m_04437956");state("alphaFunc","a","m_65380947",new Class<?>[]{int.class,float.class},GL11.GL_GREATER,.1f);state("tryBlendFuncSeparate","a","m_55656894",new Class<?>[]{int.class,int.class,int.class,int.class},GL11.GL_SRC_ALPHA,GL11.GL_ONE_MINUS_SRC_ALPHA,GL11.GL_ONE,GL11.GL_ONE_MINUS_SRC_ALPHA);
            GL11.glMatrixMode(GL11.GL_TEXTURE);GL11.glLoadIdentity();
            GL11.glMatrixMode(GL11.GL_PROJECTION);GL11.glLoadIdentity();GL11.glOrtho(0,logicalWidth,logicalHeight,0,1000,3000);GL11.glMatrixMode(GL11.GL_MODELVIEW);GL11.glLoadIdentity();GL11.glTranslatef(0,0,-2000);
            for(int i=0;i<painters.length;i++)painters[i].invoke(targets[i],arguments[i]);
            if(GL11.glGetInteger(0x8CA6)!=fb||((caps.OpenGL30||caps.GL_EXT_framebuffer_blit)&&GL11.glGetInteger(0x8CAA)!=fb))throw new IllegalStateException("GUI renderer changed the framebuffer");GL11.glReadBuffer(0x8CE0);if(packBuffer!=0)GL15.glBindBuffer(0x88EB,0);GL11.glPixelStorei(GL11.GL_PACK_ALIGNMENT,1);GL11.glPixelStorei(GL11.GL_PACK_ROW_LENGTH,0);GL11.glPixelStorei(GL11.GL_PACK_SKIP_ROWS,0);GL11.glPixelStorei(GL11.GL_PACK_SKIP_PIXELS,0);
            ByteBuffer pixels=BufferUtils.createByteBuffer(pixelWidth*pixelHeight*4);GL11.glReadPixels(0,0,pixelWidth,pixelHeight,GL11.GL_RGBA,GL11.GL_UNSIGNED_BYTE,pixels);BufferedImage image=new BufferedImage(pixelWidth,pixelHeight,BufferedImage.TYPE_INT_ARGB);
            for(int y=0;y<pixelHeight;y++)for(int x=0;x<pixelWidth;x++){int offset=((pixelHeight-1-y)*pixelWidth+x)*4,r=pixels.get(offset)&255,g=pixels.get(offset+1)&255,b=pixels.get(offset+2)&255,a=pixels.get(offset+3)&255;if(a>0){r=Math.min(255,(r*255+a/2)/a);g=Math.min(255,(g*255+a/2)/a);b=Math.min(255,(b*255+a/2)/a);}else r=g=b=0;image.setRGB(x,y,a<<24|r<<16|g<<8|b);}
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();MemoryCacheImageOutputStream output=new MemoryCacheImageOutputStream(bytes);ImageWriter writer=ImageIO.getImageWritersByFormatName("png").next();try{writer.setOutput(output);writer.write(image);output.flush();}finally{writer.dispose();output.close();}byte[] result=bytes.toByteArray();if(result.length>1048576)throw new IllegalStateException("GUI image size limit exceeded");return result;
        }finally{
            try{if(fb!=0)EXTFramebufferObject.glDeleteFramebuffersEXT(fb);if(depth!=0)EXTFramebufferObject.glDeleteRenderbuffersEXT(depth);if(color!=0)GL11.glDeleteTextures(color);GL13.glActiveTexture(GL13.GL_TEXTURE0);for(int i=0;i<saved;i++)if(GL11.glIsTexture(savedTextures[i])){GL11.glBindTexture(GL11.GL_TEXTURE_2D,savedTextures[i]);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,minFilters[i]);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,magFilters[i]);}}finally{
                try{if(caps.OpenGL30){GL30.glBindFramebuffer(0x8CA8,oldRead);GL30.glBindFramebuffer(0x8CA9,oldFramebuffer);}else if(caps.GL_EXT_framebuffer_blit){EXTFramebufferObject.glBindFramebufferEXT(0x8CA8,oldRead);EXTFramebufferObject.glBindFramebufferEXT(0x8CA9,oldFramebuffer);}else EXTFramebufferObject.glBindFramebufferEXT(0x8D40,oldFramebuffer);EXTFramebufferObject.glBindRenderbufferEXT(0x8D41,oldRenderbuffer);}finally{
                    try{GL11.glPopClientAttrib();GL11.glPopAttrib();if(caps.OpenGL20)GL20.glUseProgram(0);if(packBuffer!=0)GL15.glBindBuffer(0x88EB,packBuffer);if(unpackBuffer!=0)GL15.glBindBuffer(0x88EC,unpackBuffer);for(int i=0;i<units;i++){GL13.glActiveTexture(GL13.GL_TEXTURE0+i);restoreMatrix(GL11.GL_TEXTURE,GL11.GL_TEXTURE_STACK_DEPTH,depths[i],textures[i]);}GL13.glActiveTexture(oldActive);restoreMatrix(GL11.GL_PROJECTION,GL11.GL_PROJECTION_STACK_DEPTH,projectionDepth,projection);restoreMatrix(GL11.GL_MODELVIEW,GL11.GL_MODELVIEW_STACK_DEPTH,modelDepth,model);GL11.glMatrixMode(oldMode);}finally{for(Object[] row:caches)((Field)row[0]).set(row[1],row[2]);}
                }
            }
        }
    }
}
