package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.*;
import java.nio.*;
public class C_23014920 {
    public int f_30706543=9,f_56142666=123;
    public float f_60959653=3,f_85565820=4,f_39818106=.2f,f_85293190=.3f,f_15886489=.4f,f_05426864=.5f;
    public boolean f_54450819,f_11210598,f_89745975,f_28543058,f_76264799;
    private int glyphTexture,texturePack=-1;
    public int m_09235706(String value){
        IconFixture.client();FontFixture.measures++;f_60959653=999;if(FontFixture.mode.equals("bad-width"))return -1;
        if(FontFixture.mode.equals("font-change"))Minecraft.m_20213497().f_21497584=new C_23014920();
        int result=0;boolean bold=false;
        for(int i=0;i<value.length();){int cp=value.codePointAt(i);i+=Character.charCount(cp);if(cp==167&&i<value.length()){int code=Character.toLowerCase(value.codePointAt(i));i+=Character.charCount(value.codePointAt(i));if(code=='l')bold=true;else if("0123456789abcdefr".indexOf(code)>=0)bold=false;continue;}if(cp!=167)result+=(cp==' '?4:cp>255?8:6)+FontFixture.pack+(bold?1:0);}
        return result;
    }
    private void texture(){
        if(glyphTexture==0)glyphTexture=GL11.glGenTextures();C_37925375.m_20466433(glyphTexture);
        if(texturePack!=FontFixture.pack){ByteBuffer pixels=BufferUtils.createByteBuffer(4*4*4);for(int y=0;y<4;y++)for(int x=0;x<4;x++){boolean visible=FontFixture.pack==0?x==1||y==1:x==2||y==2;pixels.put((byte)255).put((byte)255).put((byte)255).put((byte)(visible?255:0));}pixels.flip();GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,GL11.GL_NEAREST);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,GL11.GL_NEAREST);GL11.glTexImage2D(GL11.GL_TEXTURE_2D,0,GL11.GL_RGBA8,4,4,0,GL11.GL_RGBA,GL11.GL_UNSIGNED_BYTE,pixels);texturePack=FontFixture.pack;}
    }
    private void glyph(float x,float y,float w,int rgb,boolean italic){
        C_37925375.m_64365553((rgb>>16&255)/255f,(rgb>>8&255)/255f,(rgb&255)/255f,1);float lean=italic?1:0;GL11.glBegin(GL11.GL_QUADS);GL11.glTexCoord2f(0,0);GL11.glVertex2f(x+lean,y);GL11.glTexCoord2f(1,0);GL11.glVertex2f(x+w+lean,y);GL11.glTexCoord2f(1,1);GL11.glVertex2f(x+w-lean,y+7);GL11.glTexCoord2f(0,1);GL11.glVertex2f(x-lean,y+7);GL11.glEnd();
    }
    private void pass(String value,float x,float y,int base,boolean dark){
        int rgb=base&0xffffff;boolean bold=false,italic=false,under=false,strike=false;float cursor=x;
        for(int i=0;i<value.length();){int cp=value.codePointAt(i);i+=Character.charCount(cp);if(cp==167&&i<value.length()){int code=Character.toLowerCase(value.codePointAt(i));i+=Character.charCount(value.codePointAt(i));int c="0123456789abcdef".indexOf(code);if(c>=0){int v=(c&8)!=0?85:0;rgb=(((c&4)!=0?170:0)+v)<<16|(((c&2)!=0?170:0)+v)<<8|(((c&1)!=0?170:0)+v);bold=italic=under=strike=false;}else if(code=='l')bold=true;else if(code=='o')italic=true;else if(code=='n')under=true;else if(code=='m')strike=true;else if(code=='r'){rgb=base&0xffffff;bold=italic=under=strike=false;}continue;}
            int ink=dark?(rgb&0xfcfcfc)>>2:rgb,w=(cp==' '?4:cp>255?8:6)+FontFixture.pack;if(cp!=' '&&cp!=167){glyph(cursor,y,w-1,ink,italic);if(bold)glyph(cursor+1,y,w-1,ink,italic);}
            if(under||strike){C_37925375.disableTexture();C_84615110.quad(cursor-1,y+(under?8:4),cursor+w,y+(under?9:5),(ink>>16&255)/255f,(ink>>8&255)/255f,(ink&255)/255f,1);C_37925375.m_33736929();}cursor+=w+(bold?1:0);
        }
        f_60959653=cursor;f_85565820=y;f_11210598=bold;f_89745975=italic;f_28543058=under;f_76264799=strike;f_56142666=rgb;
    }
    public int m_11445413(String value,float x,float y,int color,boolean shadow){
        IconFixture.client();IconFixture.record();FontFixture.draws++;texture();C_37925375.m_33736929();C_37925375.m_04437956();C_37925375.depth.set(false);
        if(FontFixture.mode.equals("draw-failure")){GL11.glPushMatrix();GL11.glTranslatef(5,5,5);f_85565820=777;throw new IllegalStateException("Fixture font draw failure");}
        if(FontFixture.mode.equals("draw-font-change"))Minecraft.m_20213497().f_21497584=new C_23014920();
        if(FontFixture.mode.equals("reload-during-draw"))Minecraft.m_20213497().fixtureResources.reload();
        if(FontFixture.mode.equals("read-framebuffer-change"))GL30.glBindFramebuffer(0x8CA8,0);
        if(shadow)pass(value,x+1,y+1,color,true);pass(value,x,y,color,false);return (int)f_60959653;
    }
    public String audit(){return f_60959653+","+f_85565820+","+f_39818106+","+f_85293190+","+f_15886489+","+f_05426864+","+f_56142666+","+f_54450819+f_11210598+f_89745975+f_28543058+f_76264799;}
}
