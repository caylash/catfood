package catfood.runtime.v54;
import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.Callable;
import static catfood.runtime.v54.GuiCapture.*;

/** Measures, captures and lays out bounded text with the game's active FontRenderer. */
public final class FontQuery implements Callable<Object[]> {
    private final Object client;private final String text;private final int size,color,mode,limit;private final boolean shadow;
    public FontQuery(Object client,String text,int size,boolean shadow,int color,int mode,int limit){this.client=client;this.text=text;this.size=size;this.shadow=shadow;this.color=color;this.mode=mode;this.limit=limit;}
    private static Field font,height;private static Field[] scratch;private static Method width,draw;
    private static synchronized void prepare(ClassLoader loader)throws Exception {
        if(font!=null)return;Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave"),f=type(loader,"net.minecraft.client.gui.FontRenderer","avn","net.minecraft.unmapped.C_23014920");
        Field next=field(game,"fontRendererObj","k","f_21497584");height=field(f,"FONT_HEIGHT","a","f_30706543");width=method(f,"getStringWidth","a","m_09235706",String.class);draw=method(f,"drawString","a","m_11445413",String.class,float.class,float.class,int.class,boolean.class);
        scratch=new Field[]{field(f,"posX","i","f_60959653"),field(f,"posY","j","f_85565820"),field(f,"red","m","f_39818106"),field(f,"green","o","f_85293190"),field(f,"blue","n","f_15886489"),field(f,"alpha","p","f_05426864"),field(f,"textColor","q","f_56142666"),field(f,"randomStyle","r","f_54450819"),field(f,"boldStyle","s","f_11210598"),field(f,"italicStyle","t","f_89745975"),field(f,"underlineStyle","u","f_28543058"),field(f,"strikethroughStyle","v","f_76264799")};font=next;
    }
    private static void validate(String value,boolean multiline){
        if(value==null||value.length()>256)throw new IllegalArgumentException("Minecraft text exceeds 256 UTF-16 units");
        for(int i=0;i<value.length();i++){char c=value.charAt(i);if(c==0||c=='\r'||!multiline&&c=='\n')throw new IllegalArgumentException("Invalid Minecraft text");if(Character.isHighSurrogate(c)){if(++i==value.length()||!Character.isLowSurrogate(value.charAt(i)))throw new IllegalArgumentException("Invalid Minecraft text Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalArgumentException("Invalid Minecraft text Unicode");}
    }
    private int advance(Object f,String value)throws Exception {int n=((Number)width.invoke(f,value)).intValue();if(n<0||n>32768)throw new IllegalStateException("Invalid Minecraft text width");return n;}
    private int pixels(Object f,String value,double scale)throws Exception {int n=advance(f,value);if(n==0)return 0;double total=(n+2+(shadow?1:0))*scale;return (int)Math.ceil(total);}
    private static int tokenEnd(String value,int i){int end=i+Character.charCount(value.codePointAt(i));if(value.charAt(i)=='\u00a7'&&end<value.length()&&value.charAt(end)!='\n')end+=Character.charCount(value.codePointAt(end));return end;}
    private String truncate(Object f,double scale)throws Exception {
        if(pixels(f,text,scale)<=limit)return text;String ellipsis="\u2026";if(pixels(f,ellipsis,scale)>limit)return "";String result="";
        for(int i=0;i<text.length();){int end=tokenEnd(text,i);String token=text.substring(i,end);if(token.equals("\u00a7"))break;String candidate=result+token;if(pixels(f,candidate+ellipsis,scale)>limit)break;result=candidate;i=end;}return result+ellipsis;
    }
    private String[] wrap(Object f,double scale)throws Exception {
        List<String> lines=new ArrayList<String>();String line="";char color=0;int styles=0;boolean visible=false;
        for(int i=0;i<text.length();){int end=tokenEnd(text,i);String token=text.substring(i,end);i=end;
            if(token.charAt(0)=='\u00a7'&&token.length()>1){line+=token;char code=Character.toLowerCase(token.charAt(1));int c="0123456789abcdef".indexOf(code),s="klmno".indexOf(code);if(c>=0){color=code;styles=0;}else if(s>=0)styles|=1<<s;else if(code=='r'){color=0;styles=0;}else{color='f';styles=0;}continue;}
            if(token.equals("\n")||visible&&pixels(f,line+token,scale)>limit){lines.add(line);StringBuilder carry=new StringBuilder();if(color!=0)carry.append('\u00a7').append(color);for(int s=0;s<5;s++)if((styles&(1<<s))!=0)carry.append('\u00a7').append("klmno".charAt(s));line=carry.toString();visible=false;}
            if(!token.equals("\n")){line+=token;visible=true;}
        }
        lines.add(line);if(lines.size()>257)throw new IllegalStateException("Minecraft text line limit exceeded");return lines.toArray(new String[lines.size()]);
    }
    public Object[] call()throws Exception {
        if(size!=0&&(size<8||size>128)||mode<0||mode>3||limit<0||limit>32768)throw new IllegalArgumentException("Invalid Minecraft font options");validate(text,mode==3);long epoch=FontResources.ensure(client);prepare(client.getClass().getClassLoader());Object f=font.get(client);if(f==null)throw new IllegalStateException("Minecraft font unavailable");
        int h=height.getInt(f);if(h<1||h>128)throw new IllegalStateException("Invalid Minecraft font height");double scale=(double)(size==0?h:size)/h;Object[] saved=new Object[scratch.length];for(int i=0;i<saved.length;i++)saved[i]=scratch[i].get(f);
        try{
            int w=mode>=2?0:pixels(f,text,scale),ph=(int)Math.ceil((h+2+(shadow?1:0))*scale);Object data=null;if(w>32768)throw new IllegalStateException("Minecraft text width exceeds 32768 pixels");
            if(mode==1&&w>0){int logicalWidth=advance(f,text)+2+(shadow?1:0);data=GuiCapture.capture(client,w/scale,ph/scale,w,ph,new Object[]{f},new Method[]{draw},new Object[][]{new Object[]{text,1f,1f,0xff000000|color,shadow}},new int[0]);}
            else if(mode==2)data=truncate(f,scale);else if(mode==3)data=wrap(f,scale);
            if(font.get(client)!=f||FontResources.epoch()!=epoch)throw new IllegalStateException("Minecraft font/resources changed during the query");return new Object[]{new int[]{w,ph},Long.valueOf(epoch),data};
        }finally{for(int i=0;i<saved.length;i++)scratch[i].set(f,saved[i]);}
    }
}
