package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class RaycastFixture {
    public static String mode="";
    private static int[] area;
    private static int casts,checks;
    private static void client(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Raycast off client thread");}
    public static boolean loaded(C_64041439 world,C_32594356 low,C_32594356 high,boolean allowEmpty){
        client();checks++;if(allowEmpty||low.m_62825721()!=0||high.m_62825721()!=255)throw new IllegalStateException("Invalid loaded-area query");
        area=new int[]{low.m_32364273(),low.m_23514936(),high.m_32364273(),high.m_23514936()};
        if(mode.equals("loaded-world-change"))Minecraft.m_20213497().f_28396371.f_94306729=new C_64041439(false);
        if(mode.equals("loaded-player-change"))Minecraft.m_20213497().f_28396371=new C_57778754();
        if(mode.equals("loaded-broken"))throw new IllegalStateException("Fixture loaded-area failure");
        return !mode.equals("unloaded")&&!mode.equals("loaded-world-change")&&!mode.equals("loaded-player-change");
    }
    public static C_24654288 trace(C_64041439 world,C_94584382 from,C_94584382 to,boolean liquid,boolean ignore,boolean lastMiss){
        client();casts++;if(lastMiss||area==null)throw new IllegalStateException("Raycast skipped loaded-area check");
        double[] a={from.f_96140729,from.f_95060918,from.f_88390642},b={to.f_96140729,to.f_95060918,to.f_88390642};
        if(area[0]!=(int)Math.floor(Math.min(a[0],b[0]))-1||area[1]!=(int)Math.floor(Math.min(a[2],b[2]))-1||area[2]!=(int)Math.floor(Math.max(a[0],b[0]))+1||area[3]!=(int)Math.floor(Math.max(a[2],b[2]))+1)throw new IllegalStateException("Loaded bounds do not include ray margin");
        if(mode.equals("broken"))throw new IllegalStateException("Fixture collision ray failure");
        if(mode.equals("world-change"))Minecraft.m_20213497().f_28396371.f_94306729=new C_64041439(false);
        if(mode.equals("player-change"))Minecraft.m_20213497().f_28396371=new C_57778754();
        if(mode.equals("miss"))return null;
        if(mode.equals("enum-miss"))return new C_24654288("MISS",null);
        if(mode.equals("liquid")&&!liquid||mode.equals("no-collision")&&ignore)return null;
        double[] box=mode.equals("negative")?new double[]{-3,64,-1,-2,65,0}:mode.equals("slab")?new double[]{2,64,0,3,64.5,1}:mode.equals("inside")?new double[]{0,64,0,1,65,1}:mode.equals("far")?new double[]{80,64,0,81,65,1}:new double[]{2,64,0,3,65,1};
        double near=0,far=1;int entering=-1,leaving=-1;
        for(int i=0;i<3;i++){
            double d=b[i]-a[i];if(d==0){if(a[i]<box[i]||a[i]>box[i+3])return null;continue;}
            double lo=(box[i]-a[i])/d,hi=(box[i+3]-a[i])/d;int f=i*2+(d<0?1:0),exit=i*2+(d<0?0:1);
            if(lo>hi){double temp=lo;lo=hi;hi=temp;}
            if(lo>near){near=lo;entering=f;}if(hi<far){far=hi;leaving=exit;}if(near>far)return null;
        }
        double t=entering==-1?far:near;int face=entering==-1?leaving:entering;if(face==-1)return null;
        C_32594356 pos=mode.equals("missing-position")?null:new C_32594356(mode.equals("bad-block")?Integer.MIN_VALUE:(int)box[0],(int)box[1],(int)box[2]);
        C_24654288 hit=mode.equals("shadowed")?new ShadowHit(pos):new C_24654288("BLOCK",pos){public C_32594356 m_76126067(){
            if(mode.equals("position-world-change"))Minecraft.m_20213497().f_28396371.f_94306729=new C_64041439(false);
            if(mode.equals("position-player-change"))Minecraft.m_20213497().f_28396371=new C_57778754();return super.m_76126067();
        }};
        C_28786548[] faces={C_28786548.WEST,C_28786548.EAST,C_28786548.DOWN,C_28786548.UP,C_28786548.NORTH,C_28786548.SOUTH};
        hit.f_72698539=faces[face];hit.f_94083482=new C_94584382.Shadow(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2]));
        if(mode.equals("bad-kind"))hit.f_92820457=null;
        if(mode.equals("entity-hit"))hit.f_92820457=Enum.valueOf(hit.f_92820457.getDeclaringClass(),"ENTITY");
        if(mode.equals("missing-face"))hit.f_72698539=null;
        if(mode.equals("missing-vector"))hit.f_94083482=null;
        if(mode.equals("non-finite-vector"))hit.f_94083482.f_96140729=Double.NaN;
        if(mode.equals("outside-segment"))hit.f_94083482.f_96140729=b[0]+10;
        if(mode.equals("off-segment"))hit.f_94083482.f_95060918+=1;
        if(mode.equals("out-of-range-vector"))hit.f_94083482.f_96140729=30000001;
        return hit;
    }
    public static class ShadowHit extends C_24654288 {
        public C_24654288.C_25850426 f_92820457=null;public C_94584382 f_94083482=null;public C_28786548 f_72698539=null;
        public ShadowHit(C_32594356 pos){super("BLOCK",pos);}
    }
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            if(line.equals("counts"))return checks+" "+casts;
            if(!line.startsWith("mode:"))throw new IllegalArgumentException(line);mode=line.substring(5);area=null;casts=0;checks=0;
            game.f_28396371=new C_57778754();if(mode.equals("menu"))game.f_28396371=null;else if(mode.equals("no-world"))game.f_28396371.f_94306729=null;
            return "mode "+mode;
        }).get();
    }
}
