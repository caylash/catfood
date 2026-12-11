package catfood.runtime.v53;

import catfood.runtime.v28.NbtCopy;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.lang.reflect.*;
import java.nio.*;
import java.util.*;
import java.util.concurrent.Callable;
import javax.imageio.*;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.*;

/** Captures a copied stack using the game's GUI renderer; no game object escapes. */
public final class ItemIconQuery implements Callable<Object[]> {
    private final Object client;
    private final int slot,source,size;
    private final boolean overlays,glint;
    public ItemIconQuery(Object client,int slot,int source,int size,boolean overlays,boolean glint){this.client=client;this.slot=slot;this.source=source;this.size=size;this.overlays=overlays;this.glint=glint;}
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args)throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static Field playerField,worldField,inventory,main,armor,container,slots,slotId,window,count,font,zLevel;
    private static Method getStack,copy,tag,renderer,render,renderGlint,overlay,lighting,activeTexture,getTextures,getTexture;
    private static Field atlasLocation,atlasId;
    private static Field[] atlasFlags;
    private static Class<?> stackType,slotType,stateType;
    private static boolean sourceReady,renderReady;
    private static synchronized void prepareSource(ClassLoader loader)throws Exception {
        if(sourceReady)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave"),entity=type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),player=type(loader,"net.minecraft.entity.player.EntityPlayer","wn","net.minecraft.unmapped.C_40996800"),inv=type(loader,"net.minecraft.entity.player.InventoryPlayer","wm","net.minecraft.unmapped.C_87542771"),box=type(loader,"net.minecraft.inventory.Container","xi","net.minecraft.unmapped.C_46053237");
        stackType=type(loader,"net.minecraft.item.ItemStack","zx","net.minecraft.unmapped.C_88708284");slotType=type(loader,"net.minecraft.inventory.Slot","yg","net.minecraft.unmapped.C_12356698");
        playerField=field(game,"thePlayer","h","f_28396371");worldField=field(entity,"worldObj","o","f_94306729");inventory=field(player,"inventory","bi","f_29439708");main=field(inv,"mainInventory","a","f_35249023");armor=field(inv,"armorInventory","b","f_52412003");container=field(player,"openContainer","bk","f_25936683");slots=field(box,"inventorySlots","c","f_84566804");window=field(box,"windowId","d","f_66294390");slotId=field(slotType,"slotNumber","e","f_00184299");count=field(stackType,"stackSize","b","f_60602012");
        getStack=method(slotType,"getStack","d","m_96527510");copy=method(stackType,"copy","k","m_73216943");tag=method(stackType,"getTagCompound","o","m_26390291");sourceReady=true;
    }
    private Object[] select()throws Exception {
        Object player=playerField.get(client);if(player==null)return null;Object world=worldField.get(player),holder,collection,entry=null,item=null;int id=0;
        if(source==2){
            holder=container.get(player);if(holder==null)throw new IllegalStateException("Container unavailable");id=window.getInt(holder);if(id<0)throw new IllegalStateException("Invalid container window");collection=slots.get(holder);
            if(!(collection instanceof java.util.List)||((java.util.List<?>)collection).size()>128)throw new IllegalStateException("Invalid container slots");Set<Integer> seen=new HashSet<Integer>();
            for(Object candidate:(java.util.List<?>)collection){if(!slotType.isInstance(candidate))throw new IllegalStateException("Invalid container slot");int n=slotId.getInt(candidate);if(n<0||n>32767||!seen.add(n))throw new IllegalStateException("Invalid container slot ID");if(n==slot)entry=candidate;}
            if(entry==null)throw new IllegalArgumentException("Container slot unavailable");item=getStack.invoke(entry);
        }else{
            holder=inventory.get(player);if(holder==null)throw new IllegalStateException("Inventory unavailable");collection=(source==0?main:armor).get(holder);
            if(collection==null||!collection.getClass().isArray()||Array.getLength(collection)!=(source==0?36:4))throw new IllegalStateException("Invalid inventory slots");item=Array.get(collection,slot);
        }
        return new Object[]{player,world,holder,collection,entry,item,Integer.valueOf(id)};
    }
    private void check(Object[] before)throws Exception {
        Object[] after=select();if(after==null)throw new IllegalStateException("Item source changed during icon capture");
        for(int i=0;i<before.length;i++)if(i==6?!before[i].equals(after[i]):before[i]!=after[i])throw new IllegalStateException("Item source changed during icon capture");
    }
    private static synchronized void prepareRender(ClassLoader loader)throws Exception {
        if(renderReady)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave"),r=type(loader,"net.minecraft.client.renderer.entity.RenderItem","bjh","net.minecraft.unmapped.C_84615110"),f=type(loader,"net.minecraft.client.gui.FontRenderer","avn","net.minecraft.unmapped.C_23014920"),tm=type(loader,"net.minecraft.client.renderer.texture.TextureManager","bmj","net.minecraft.unmapped.C_82920792"),location=type(loader,"net.minecraft.util.ResourceLocation","jy","net.minecraft.unmapped.C_22168528"),texture=type(loader,"net.minecraft.client.renderer.texture.AbstractTexture","bly","net.minecraft.unmapped.C_52359403");
        getTextures=method(game,"getTextureManager","P","m_65924382");getTexture=method(tm,"getTexture","b","m_17123242",location);atlasLocation=field(type(loader,"net.minecraft.client.renderer.texture.TextureMap","bmh","net.minecraft.unmapped.C_83717615"),"locationBlocksTexture","g","f_81085627");atlasId=field(texture,"glTextureId","a","f_49682300");
        atlasFlags=new Field[]{field(texture,"blur","b","f_79480756"),field(texture,"mipmap","c","f_72619256"),field(texture,"blurLast","d","f_73589103"),field(texture,"mipmapLast","e","f_85423224")};
        stateType=type(loader,"net.minecraft.client.renderer.GlStateManager","bfl","net.minecraft.unmapped.C_37925375");
        renderer=method(game,"getRenderItem","ag","m_84598725");font=field(game,"fontRendererObj","k","f_21497584");zLevel=field(r,"zLevel","a","f_33518325");
        render=method(r,"renderItemIntoGUI","a","m_88764363",stackType,int.class,int.class);renderGlint=method(r,"renderItemAndEffectIntoGUI","b","m_28591838",stackType,int.class,int.class);overlay=method(r,"renderItemOverlayIntoGUI","a","m_69117106",f,stackType,int.class,int.class,String.class);
        lighting=method(type(loader,"net.minecraft.client.renderer.RenderHelper","avc","net.minecraft.unmapped.C_14999373"),"enableGUIStandardItemLighting","c","m_28358909");
        activeTexture=method(stateType,"setActiveTexture","g","m_79158255",int.class);renderReady=true;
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
    private byte[] capture(Object item)throws Exception {
        ContextCapabilities caps=GLContext.getCapabilities();if(!caps.OpenGL15||!caps.GL_EXT_framebuffer_object)throw new IllegalStateException("Item icons require OpenGL 1.5 and EXT framebuffer support");
        if(caps.OpenGL20&&GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM)!=0)throw new IllegalStateException("Item icons require an idle shader program");
        if(GL11.glGetInteger(GL11.GL_ATTRIB_STACK_DEPTH)>=GL11.glGetInteger(GL11.GL_MAX_ATTRIB_STACK_DEPTH)||GL11.glGetInteger(GL11.GL_CLIENT_ATTRIB_STACK_DEPTH)>=GL11.glGetInteger(GL11.GL_MAX_CLIENT_ATTRIB_STACK_DEPTH))throw new IllegalStateException("Graphics attribute stack unavailable");
        List<Object[]> caches=new ArrayList<Object[]>();cache(null,stateType,caches,Collections.newSetFromMap(new IdentityHashMap<Object,Boolean>()));
        Object renderItem=renderer.invoke(client),text=font.get(client),atlas=getTexture.invoke(getTextures.invoke(client),atlasLocation.get(null));
        if(renderItem==null||text==null||atlas==null||atlasId.getInt(atlas)<=0)throw new IllegalStateException("Item renderer or atlas unavailable");float oldZ=zLevel.getFloat(renderItem);boolean[] flags=new boolean[4];for(int i=0;i<4;i++)flags[i]=atlasFlags[i].getBoolean(atlas);
        int oldMode=GL11.glGetInteger(GL11.GL_MATRIX_MODE),oldActive=GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE),oldFramebuffer=GL11.glGetInteger(0x8CA6),oldRead=caps.OpenGL30||caps.GL_EXT_framebuffer_blit?GL11.glGetInteger(0x8CAA):oldFramebuffer,oldRenderbuffer=GL11.glGetInteger(0x8CA7);
        boolean pbo=caps.OpenGL21||caps.GL_ARB_pixel_buffer_object;int packBuffer=pbo?GL11.glGetInteger(0x88ED):0,unpackBuffer=pbo?GL11.glGetInteger(0x88EF):0;
        int projectionDepth=GL11.glGetInteger(GL11.GL_PROJECTION_STACK_DEPTH),modelDepth=GL11.glGetInteger(GL11.GL_MODELVIEW_STACK_DEPTH),units=Math.min(8,GL11.glGetInteger(GL13.GL_MAX_TEXTURE_UNITS));
        FloatBuffer projection=null,model=null;FloatBuffer[] textures=new FloatBuffer[units];int[] depths=new int[units];
        try{projection=matrix(GL11.GL_PROJECTION,GL11.GL_PROJECTION_MATRIX);model=matrix(GL11.GL_MODELVIEW,GL11.GL_MODELVIEW_MATRIX);for(int i=0;i<units;i++){GL13.glActiveTexture(GL13.GL_TEXTURE0+i);depths[i]=GL11.glGetInteger(GL11.GL_TEXTURE_STACK_DEPTH);textures[i]=matrix(GL11.GL_TEXTURE,GL11.GL_TEXTURE_MATRIX);}}finally{GL13.glActiveTexture(oldActive);GL11.glMatrixMode(oldMode);}
        int fb=0,depth=0,color=0,minFilter=0,magFilter=0;boolean atlasSaved=false;GL11.glPushAttrib(GL11.GL_ALL_ATTRIB_BITS);GL11.glPushClientAttrib(GL11.GL_ALL_CLIENT_ATTRIB_BITS);
        try {
            activeTexture.invoke(null,GL13.GL_TEXTURE0);state("bindTexture","i","m_20466433",new Class<?>[]{int.class},atlasId.getInt(atlas));minFilter=GL11.glGetTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER);magFilter=GL11.glGetTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER);atlasSaved=true;
            fb=EXTFramebufferObject.glGenFramebuffersEXT();depth=EXTFramebufferObject.glGenRenderbuffersEXT();color=GL11.glGenTextures();if(fb==0||depth==0||color==0)throw new IllegalStateException("Could not allocate item framebuffer");
            state("bindTexture","i","m_20466433",new Class<?>[]{int.class},color);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,GL11.GL_NEAREST);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,GL11.GL_NEAREST);
            if(unpackBuffer!=0)GL15.glBindBuffer(0x88EC,0);GL11.glTexImage2D(GL11.GL_TEXTURE_2D,0,GL11.GL_RGBA8,size,size,0,GL11.GL_RGBA,GL11.GL_UNSIGNED_BYTE,(ByteBuffer)null);
            EXTFramebufferObject.glBindFramebufferEXT(0x8D40,fb);EXTFramebufferObject.glFramebufferTexture2DEXT(0x8D40,0x8CE0,GL11.GL_TEXTURE_2D,color,0);EXTFramebufferObject.glBindRenderbufferEXT(0x8D41,depth);EXTFramebufferObject.glRenderbufferStorageEXT(0x8D41,GL14.GL_DEPTH_COMPONENT16,size,size);EXTFramebufferObject.glFramebufferRenderbufferEXT(0x8D40,0x8D00,0x8D41,depth);
            if(EXTFramebufferObject.glCheckFramebufferStatusEXT(0x8D40)!=0x8CD5)throw new IllegalStateException("Incomplete item framebuffer");GL11.glDrawBuffer(0x8CE0);GL11.glReadBuffer(0x8CE0);GL11.glViewport(0,0,size,size);GL11.glDisable(GL11.GL_SCISSOR_TEST);
            state("colorMask","a","m_61633217",new Class<?>[]{boolean.class,boolean.class,boolean.class,boolean.class},true,true,true,true);state("depthMask","a","m_94091499",new Class<?>[]{boolean.class},true);state("clearColor","a","m_50954362",new Class<?>[]{float.class,float.class,float.class,float.class},0f,0f,0f,0f);GL11.glClearDepth(1);GL11.glClear(GL11.GL_COLOR_BUFFER_BIT|GL11.GL_DEPTH_BUFFER_BIT);
            for(int i=1;i<units;i++){activeTexture.invoke(null,GL13.GL_TEXTURE0+i);state("disableTexture2D","x","m_52015173");}activeTexture.invoke(null,GL13.GL_TEXTURE0);GL11.glTexEnvi(GL11.GL_TEXTURE_ENV,GL11.GL_TEXTURE_ENV_MODE,GL11.GL_MODULATE);GL11.glDisable(GL11.GL_STENCIL_TEST);GL11.glDisable(GL11.GL_COLOR_LOGIC_OP);GL11.glDisable(GL11.GL_DITHER);GL11.glFrontFace(GL11.GL_CCW);GL11.glPolygonMode(GL11.GL_FRONT_AND_BACK,GL11.GL_FILL);
            state("enableTexture2D","w","m_33736929");state("enableAlpha","d","m_65692258");state("enableBlend","l","m_94088189");state("enableDepth","j","m_62426402");state("disableFog","n","m_31619385");state("color","c","m_64365553",new Class<?>[]{float.class,float.class,float.class,float.class},1f,1f,1f,1f);state("depthFunc","c","m_85656715",new Class<?>[]{int.class},GL11.GL_LEQUAL);
            GL11.glMatrixMode(GL11.GL_PROJECTION);GL11.glLoadIdentity();GL11.glOrtho(0,18,18,0,1000,3000);GL11.glMatrixMode(GL11.GL_MODELVIEW);GL11.glLoadIdentity();GL11.glTranslatef(0,0,-2000);lighting.invoke(null);zLevel.setFloat(renderItem,0);
            (glint?renderGlint:render).invoke(renderItem,item,1,1);if(overlays)overlay.invoke(renderItem,text,item,1,1,null);
            if(GL11.glGetInteger(0x8CA6)!=fb||((caps.OpenGL30||caps.GL_EXT_framebuffer_blit)&&GL11.glGetInteger(0x8CAA)!=fb))throw new IllegalStateException("Item renderer changed the framebuffer");GL11.glReadBuffer(0x8CE0);if(packBuffer!=0)GL15.glBindBuffer(0x88EB,0);GL11.glPixelStorei(GL11.GL_PACK_ALIGNMENT,1);GL11.glPixelStorei(GL11.GL_PACK_ROW_LENGTH,0);GL11.glPixelStorei(GL11.GL_PACK_SKIP_ROWS,0);GL11.glPixelStorei(GL11.GL_PACK_SKIP_PIXELS,0);
            ByteBuffer pixels=BufferUtils.createByteBuffer(size*size*4);GL11.glReadPixels(0,0,size,size,GL11.GL_RGBA,GL11.GL_UNSIGNED_BYTE,pixels);BufferedImage image=new BufferedImage(size,size,BufferedImage.TYPE_INT_ARGB);
            for(int y=0;y<size;y++)for(int x=0;x<size;x++){int offset=((size-1-y)*size+x)*4,r=pixels.get(offset)&255,g=pixels.get(offset+1)&255,b=pixels.get(offset+2)&255,a=pixels.get(offset+3)&255;if(a>0){r=Math.min(255,(r*255+a/2)/a);g=Math.min(255,(g*255+a/2)/a);b=Math.min(255,(b*255+a/2)/a);}else r=g=b=0;image.setRGB(x,y,a<<24|r<<16|g<<8|b);}
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();MemoryCacheImageOutputStream output=new MemoryCacheImageOutputStream(bytes);ImageWriter writer=ImageIO.getImageWritersByFormatName("png").next();try{writer.setOutput(output);writer.write(image);output.flush();}finally{writer.dispose();output.close();}byte[] result=bytes.toByteArray();if(result.length>131072)throw new IllegalStateException("Item icon size limit exceeded");return result;
        }finally{
            try{if(fb!=0)EXTFramebufferObject.glDeleteFramebuffersEXT(fb);if(depth!=0)EXTFramebufferObject.glDeleteRenderbuffersEXT(depth);if(color!=0)GL11.glDeleteTextures(color);if(atlasSaved){GL13.glActiveTexture(GL13.GL_TEXTURE0);GL11.glBindTexture(GL11.GL_TEXTURE_2D,atlasId.getInt(atlas));GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,minFilter);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,magFilter);}}finally{
                try{if(caps.OpenGL30){GL30.glBindFramebuffer(0x8CA8,oldRead);GL30.glBindFramebuffer(0x8CA9,oldFramebuffer);}else if(caps.GL_EXT_framebuffer_blit){EXTFramebufferObject.glBindFramebufferEXT(0x8CA8,oldRead);EXTFramebufferObject.glBindFramebufferEXT(0x8CA9,oldFramebuffer);}else EXTFramebufferObject.glBindFramebufferEXT(0x8D40,oldFramebuffer);EXTFramebufferObject.glBindRenderbufferEXT(0x8D41,oldRenderbuffer);}finally{
                    try{GL11.glPopClientAttrib();GL11.glPopAttrib();if(caps.OpenGL20)GL20.glUseProgram(0);if(packBuffer!=0)GL15.glBindBuffer(0x88EB,packBuffer);if(unpackBuffer!=0)GL15.glBindBuffer(0x88EC,unpackBuffer);for(int i=0;i<units;i++){GL13.glActiveTexture(GL13.GL_TEXTURE0+i);restoreMatrix(GL11.GL_TEXTURE,GL11.GL_TEXTURE_STACK_DEPTH,depths[i],textures[i]);}GL13.glActiveTexture(oldActive);restoreMatrix(GL11.GL_PROJECTION,GL11.GL_PROJECTION_STACK_DEPTH,projectionDepth,projection);restoreMatrix(GL11.GL_MODELVIEW,GL11.GL_MODELVIEW_STACK_DEPTH,modelDepth,model);GL11.glMatrixMode(oldMode);}finally{zLevel.setFloat(renderItem,oldZ);for(int i=0;i<4;i++)atlasFlags[i].setBoolean(atlas,flags[i]);for(Object[] row:caches)((Field)row[0]).set(row[1],row[2]);}
                }
            }
        }
    }
    public Object[] call()throws Exception {
        if(source<0||source>2||slot<0||slot>(source==0?35:source==1?3:32767)||size<16||size>128)throw new IllegalArgumentException("Invalid item icon arguments");
        ClassLoader loader=client.getClass().getClassLoader();prepareSource(loader);Object[] selected=select();if(selected==null)return new Object[]{"no_player"};Object item=selected[5];if(item==null){check(selected);return new Object[]{"empty"};}
        if(!stackType.isInstance(item)||count.getInt(item)<0)throw new IllegalStateException("Invalid item stack");if(count.getInt(item)==0){check(selected);return new Object[]{"empty"};}
        NbtCopy.readCompound(tag.invoke(item));Object captured=copy.invoke(item);if(captured==item||!stackType.isInstance(captured))throw new IllegalStateException("Invalid item stack copy");check(selected);prepareRender(loader);byte[] png=capture(captured);check(selected);return new Object[]{"ok",png};
    }
}
