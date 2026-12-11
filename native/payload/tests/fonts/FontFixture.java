package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import java.util.*;
public class FontFixture {
    public static String mode="";public static int pack,measures,draws;
    private static String baseline;
    public static class Resources implements C_67935091 {
        public final List<C_65593626> listeners=new ArrayList<C_65593626>();
        public void m_53526000(C_65593626 listener){IconFixture.client();listeners.add(listener);listener.reload(this);}
        public void reload(){IconFixture.client();pack=pack==0?1:0;for(C_65593626 listener:new ArrayList<C_65593626>(listeners))listener.reload(this);}
    }
    public static String command(String line)throws Exception {
        if(line.equals("init")){IconFixture.command("init");}
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            IconFixture.client();if(line.equals("init")){baseline=game.f_21497584.audit();return "ready";}
            if(line.equals("stats"))return draws+" "+measures+" "+game.fixtureResources.listeners.size();
            if(line.equals("reload")){game.fixtureResources.reload();return "reloaded";}
            if(line.equals("verify")){if(!game.f_21497584.audit().equals(baseline))throw new IllegalStateException("Font scratch state changed: "+game.f_21497584.audit());return IconFixture.commandInlineVerify();}
            if(line.startsWith("pixels:")){
                String[] parts=line.split(":",5);String value=new String(java.util.Base64.getDecoder().decode(parts[4]),java.nio.charset.StandardCharsets.UTF_8);Class<?> query=Class.forName("catfood.runtime.v54.FontQuery");Object task=query.getConstructor(Object.class,String.class,int.class,boolean.class,int.class,int.class,int.class).newInstance(game,value,Integer.parseInt(parts[1]),Boolean.parseBoolean(parts[2]),Integer.parseInt(parts[3],16),1,0);Object[] result=(Object[])((java.util.concurrent.Callable<?>)task).call();java.awt.image.BufferedImage image=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream((byte[])result[2]));int opaque=0,red=0,blue=0,dark=0;for(int y=0;y<image.getHeight();y++)for(int x=0;x<image.getWidth();x++){int rgba=image.getRGB(x,y);if((rgba>>>24)!=0){opaque++;int rgb=rgba&0xffffff;if(rgb==0xff5555)red++;if(rgb==0x5555ff)blue++;if(rgb==0x15153f)dark++;}}return image.getWidth()+" "+image.getHeight()+" "+Integer.toHexString(image.getRGB(0,0))+" "+opaque+" "+red+" "+blue+" "+dark;
            }
            if(!line.startsWith("mode:"))throw new IllegalArgumentException(line);mode=line.substring(5);draws=measures=0;pack=0;if(mode.equals("bad-height"))game.f_21497584.f_30706543=0;else game.f_21497584.f_30706543=mode.equals("short-height")?1:9;return "mode "+mode;
        }).get();
    }
}
