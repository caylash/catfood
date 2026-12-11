import catfood.runtime.v22.MobQuery;

public class MobProjectionTest {
    static void check(boolean value){if(!value)throw new AssertionError();}
    public static void main(String[] args) {
        double[] identity={1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1};
        double[] perspective={1,0,0,0,0,1,0,0,0,0,-1.002,-1,0,0,-.2002,0};
        int[] viewport={0,0,800,600};
        double[] box=MobQuery.project(new double[]{-1,-1,-11,1,1,-9},identity,perspective,viewport);
        check(box!=null&&box[0]<400&&box[2]>400&&box[1]<300&&box[3]>300);
        check(MobQuery.project(new double[]{-1,-1,9,1,1,11},identity,perspective,viewport)==null);
        check(MobQuery.project(new double[]{100,0,-11,101,1,-9},identity,perspective,viewport)==null);
        box=MobQuery.project(new double[]{-.1,-.1,-1,.1,.1,.1},identity,perspective,viewport);
        check(box!=null);for(double v:box)check(Double.isFinite(v));
        check(box[0]>=0&&box[1]>=0&&box[2]<=800&&box[3]<=600);
        box=MobQuery.project(new double[]{-100,-100,-11,100,100,-9},identity,perspective,viewport);
        check(box!=null&&box[0]==0&&box[1]==0&&box[2]==800&&box[3]==600);
        double[] yaw={0,0,-1,0,0,1,0,0,1,0,0,0,0,0,0,1};
        box=MobQuery.project(new double[]{9,-1,-1,11,1,1},yaw,perspective,viewport);
        check(box!=null&&box[0]<400&&box[2]>400);
        double[] translated=identity.clone();translated[12]=-10;
        box=MobQuery.project(new double[]{9,-1,-11,11,1,-9},translated,perspective,viewport);
        check(box!=null&&box[0]<400&&box[2]>400);
        check(MobQuery.project(new double[]{-1,-1,-200,1,1,-150},identity,perspective,viewport)==null);
        java.util.Random random=new java.util.Random(42);
        for(int i=0;i<2000;i++) {
            double x=random.nextDouble()*60-30,y=random.nextDouble()*20-10,z=random.nextDouble()*80-60;
            double[] candidate={x,y,z,x+.1+random.nextDouble()*4,y+.1+random.nextDouble()*4,z+.1+random.nextDouble()*4};
            double angle=random.nextDouble()*Math.PI*2,c=Math.cos(angle),sine=Math.sin(angle);
            double[] camera={c,0,-sine,0,0,1,0,0,sine,0,c,0,random.nextDouble()*20-10,random.nextDouble()*6-3,random.nextDouble()*20-10,1};
            double[] old=catfood.runtime.v5.MobQuery.project(candidate,camera,perspective,viewport),next=MobQuery.project(candidate,camera,perspective,viewport);
            check((old==null)==(next==null));if(old!=null)for(int j=0;j<4;j++)check(Math.abs(old[j]-next[j])<.000001);
        }
        System.out.println("Mob projection clipping tests passed");
    }
}
