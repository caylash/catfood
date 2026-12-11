import catfood.runtime.v22.Projection;
public class PointProjectionTest {
    private static void check(boolean value){if(!value)throw new AssertionError();}
    public static void main(String[] args){
        double[] identity={1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1};
        double[] perspective={1,0,0,0,0,1,0,0,0,0,-1.002,-1,0,0,-.2002,0},out=new double[3];
        int[] viewport={0,0,800,600};double[] matrix=Projection.combined(identity,perspective);
        check(Projection.point(0,0,-10,matrix,viewport,out));check(out[0]==400&&out[1]==300&&out[2]>0&&out[2]<1);
        check(!Projection.point(0,0,10,matrix,viewport,out));check(!Projection.point(1000,0,-10,matrix,viewport,out));
        check(!Projection.point(0,0,-.01,matrix,viewport,out));check(!Projection.point(0,0,-200,matrix,viewport,out));
        check(!Projection.point(Double.NaN,0,-10,matrix,viewport,out));
        java.util.Random random=new java.util.Random(42);
        for(int i=0;i<2000;i++){
            double x=random.nextDouble()*60-30,y=random.nextDouble()*40-20,z=random.nextDouble()*150-120;
            double w=-z,clipZ=-1.002*z-.2002;
            boolean visible=w>1e-8&&Math.abs(x)<=w&&Math.abs(y)<=w&&Math.abs(clipZ)<=w;
            check(Projection.point(x,y,z,matrix,viewport,out)==visible);
            if(visible){check(Math.abs(out[0]-(x/w+1)*400)<1e-7);check(Math.abs(out[1]-(300-y/w*300))<1e-7);check(Math.abs(out[2]-(clipZ/w+1)/2)<1e-7);}
        }
        System.out.println("Point projection, clipping and deterministic reference checks passed");
    }
}
