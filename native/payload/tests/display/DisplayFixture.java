package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class DisplayFixture {
    public static String mode="";
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            if(!line.startsWith("mode:"))throw new IllegalArgumentException(line);mode=line.substring(5);
            game.f_58088711=new C_76792751.Shadow();C_76792751 s=game.f_58088711;
            C_38554624.f_49683873=new C_88121482();java.util.Map<String,Object> entries=C_38554624.f_49683873.f_70417737;
            if(mode.equals("updated")){s.f_24379561=95;s.f_38408446=8;s.f_16434998=3;s.f_33865429=2;s.f_57743530=true;s.f_06955029=true;s.f_30640995="ja_JP";entries.put("menu.singleplayer","\u30b7\u30f3\u30b0\u30eb\u30d7\u30ec\u30a4");}
            if(mode.equals("no-settings"))game.f_58088711=null;
            if(mode.equals("nan"))s.f_24379561=Float.NaN;
            if(mode.equals("infinity"))s.f_38408446=Float.POSITIVE_INFINITY;
            if(mode.equals("negative-scale"))s.f_16434998=-1;
            if(mode.equals("bad-perspective"))s.f_33865429=3;
            if(mode.equals("null-language"))s.f_30640995=null;
            if(mode.equals("bad-language"))s.f_30640995="\uD800";
            if(mode.equals("long-language"))s.f_30640995=repeat("x",65);
            if(mode.equals("no-locale"))C_38554624.f_49683873=null;
            if(mode.equals("no-map"))C_38554624.f_49683873.f_70417737=null;
            if(mode.equals("bad-value"))entries.put("menu.singleplayer",Integer.valueOf(5));
            if(mode.equals("bad-unicode"))entries.put("menu.singleplayer","\uDC00");
            if(mode.equals("nul"))entries.put("menu.singleplayer","a\u0000b");
            if(mode.equals("long-template"))entries.put("menu.singleplayer",repeat("x",4097));
            if(mode.equals("huge-width"))entries.put("menu.singleplayer","%1000000000s");
            if(mode.equals("huge-precision"))entries.put("menu.singleplayer","%.1000000000f");
            if(mode.equals("huge-index"))entries.put("menu.singleplayer","%2147483647$s");
            if(mode.equals("many-placeholders"))entries.put("menu.singleplayer",repeat("%s",33));
            if(mode.equals("bad-placeholder"))entries.put("menu.singleplayer","%");
            if(mode.equals("long-result"))entries.put("menu.singleplayer",repeat("%1$4096s",5));
            return "mode "+mode;
        }).get();
    }
    private static String repeat(String text,int count){StringBuilder out=new StringBuilder();for(int i=0;i<count;i++)out.append(text);return out.toString();}
}
