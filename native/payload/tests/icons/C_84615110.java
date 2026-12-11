package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import org.lwjgl.opengl.*;
public class C_84615110 {
    public float f_33518325=37;
    public void m_88764363(C_88708284 stack,int x,int y){
        IconFixture.client();IconFixture.record();IconFixture.renders++;IconFixture.lastCount=stack.f_60602012;
        if(stack==IconFixture.original)throw new IllegalStateException("Renderer received live inventory stack");
        C_52359403 atlas=Minecraft.m_20213497().m_65924382().atlas;C_37925375.m_20466433(atlas.f_49682300);atlas.f_79480756=false;atlas.f_72619256=false;atlas.f_73589103=true;
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MIN_FILTER,GL11.GL_NEAREST);GL11.glTexParameteri(GL11.GL_TEXTURE_2D,GL11.GL_TEXTURE_MAG_FILTER,GL11.GL_NEAREST);
        C_37925375.disableTexture();C_37925375.m_04437956();C_37925375.alpha.set(false);C_37925375.blend.set(false);
        if(IconFixture.mode.equals("render-failure")){GL11.glPushMatrix();GL11.glTranslatef(8,3,2);f_33518325=999;throw new IllegalStateException("Fixture renderer failure");}
        if(IconFixture.mode.equals("framebuffer-change"))EXTFramebufferObject.glBindFramebufferEXT(0x8D40,0);
        if(IconFixture.mode.equals("read-framebuffer-change"))GL30.glBindFramebuffer(0x8CA8,0);
        boolean modded=stack.m_23235460().getClass().getSimpleName().equals("ModItem");quad(x,y,x+16,y+8,modded?1:0,modded?0:1,0,1);quad(x,y+8,x+16,y+16,0,0,1,1);
        if(IconFixture.mode.equals("world-change"))Minecraft.m_20213497().f_28396371.f_94306729=new C_64041439(false);
        if(IconFixture.mode.equals("player-change"))Minecraft.m_20213497().f_28396371=new C_57778754();
        if(IconFixture.mode.equals("slot-change"))Minecraft.m_20213497().f_28396371.f_29439708.f_35249023[0]=new C_88708284();
        if(IconFixture.mode.equals("container-change"))Minecraft.m_20213497().f_28396371.f_25936683=new C_46053237();
        if(IconFixture.mode.equals("window-change"))Minecraft.m_20213497().f_28396371.f_25936683.f_66294390++;
        if(IconFixture.mode.equals("mutate-copy"))stack.f_60602012=1;
        if(IconFixture.mode.equals("shader-change"))GL20.glUseProgram(IconFixture.program);
    }
    public void m_28591838(C_88708284 stack,int x,int y){m_88764363(stack,x,y);IconFixture.glints++;quad(x+6,y+6,x+10,y+10,1,0,1,1);}
    public void m_69117106(C_23014920 font,C_88708284 stack,int x,int y,String text){IconFixture.overlays++;if(stack.f_60602012>1)quad(x+12,y+1,x+15,y+4,1,1,1,1);if(stack.m_47232453())quad(x+2,y+13,x+14,y+15,1,1,0,1);}
    public static void quad(double x,double y,double right,double bottom,float r,float g,float b,float a){GL11.glDisable(GL11.GL_DEPTH_TEST);C_37925375.depth.enabled=false;C_37925375.m_64365553(r,g,b,a);GL11.glBegin(GL11.GL_QUADS);GL11.glVertex2d(x,y);GL11.glVertex2d(right,y);GL11.glVertex2d(right,bottom);GL11.glVertex2d(x,bottom);GL11.glEnd();}
}
