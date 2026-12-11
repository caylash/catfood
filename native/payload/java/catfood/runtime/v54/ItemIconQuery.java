package catfood.runtime.v54;

import catfood.runtime.v28.NbtCopy;
import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.Callable;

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
    private byte[] capture(Object item)throws Exception {
        Object renderItem=renderer.invoke(client),text=font.get(client),atlas=getTexture.invoke(getTextures.invoke(client),atlasLocation.get(null));
        if(renderItem==null||text==null||atlas==null||atlasId.getInt(atlas)<=0)throw new IllegalStateException("Item renderer or atlas unavailable");float oldZ=zLevel.getFloat(renderItem);boolean[] flags=new boolean[4];for(int i=0;i<4;i++)flags[i]=atlasFlags[i].getBoolean(atlas);
        try{zLevel.setFloat(renderItem,0);Object[] targets=overlays?new Object[]{null,renderItem,renderItem}:new Object[]{null,renderItem};Method[] methods=overlays?new Method[]{lighting,glint?renderGlint:render,overlay}:new Method[]{lighting,glint?renderGlint:render};Object[][] args=overlays?new Object[][]{new Object[0],new Object[]{item,1,1},new Object[]{text,item,1,1,null}}:new Object[][]{new Object[0],new Object[]{item,1,1}};byte[] png=GuiCapture.capture(client,18,18,size,size,targets,methods,args,new int[]{atlasId.getInt(atlas)});if(png.length>131072)throw new IllegalStateException("Item icon size limit exceeded");return png;}
        finally{zLevel.setFloat(renderItem,oldZ);for(int i=0;i<4;i++)atlasFlags[i].setBoolean(atlas,flags[i]);}
    }
    public Object[] call()throws Exception {
        if(source<0||source>2||slot<0||slot>(source==0?35:source==1?3:32767)||size<16||size>128)throw new IllegalArgumentException("Invalid item icon arguments");
        ClassLoader loader=client.getClass().getClassLoader();prepareSource(loader);Object[] selected=select();if(selected==null)return new Object[]{"no_player"};Object item=selected[5];if(item==null){check(selected);return new Object[]{"empty"};}
        if(!stackType.isInstance(item)||count.getInt(item)<0)throw new IllegalStateException("Invalid item stack");if(count.getInt(item)==0){check(selected);return new Object[]{"empty"};}
        NbtCopy.readCompound(tag.invoke(item));Object captured=copy.invoke(item);if(captured==item||!stackType.isInstance(captured))throw new IllegalStateException("Invalid item stack copy");check(selected);prepareRender(loader);byte[] png=capture(captured);check(selected);return new Object[]{"ok",png};
    }
}
