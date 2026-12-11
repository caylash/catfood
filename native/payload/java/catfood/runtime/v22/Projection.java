package catfood.runtime.v22;
public final class Projection {
    public static double[] combined(double[] model,double[] projection) {
        double[] result=new double[16];
        for(int column=0;column<4;column++)for(int row=0;row<4;row++) {
            int at=column*4;
            result[at+row]=projection[row]*model[at]+projection[4+row]*model[at+1]+projection[8+row]*model[at+2]+projection[12+row]*model[at+3];
        }
        return result;
    }
    public static boolean box(double[] box,double[] matrix,int[] viewport,double[] corners,double[] result) {
        for(int i=0;i<8;i++) {
            double x=box[(i&1)==0?0:3],y=box[(i&2)==0?1:4],z=box[(i&4)==0?2:5];int at=i*4;
            for(int row=0;row<4;row++)corners[at+row]=matrix[row]*x+matrix[4+row]*y+matrix[8+row]*z+matrix[12+row];
        }
        double minX=Double.POSITIVE_INFINITY,minY=minX,maxX=-minX,maxY=-minX;
        for(int i=0;i<8;i++)for(int bit=1;bit<=4;bit*=2) {
            if((i&bit)!=0)continue;
            int a=i*4,b=(i|bit)*4;double lo=0,hi=1;
            for(int plane=4;plane<6&&lo<=hi;plane++) {
                int axis=plane/2;double sign=(plane&1)==0?1:-1;
                double av=corners[a+3]+sign*corners[a+axis],bv=corners[b+3]+sign*corners[b+axis];
                if(av<0&&bv<0){lo=2;break;}
                if(av<0)lo=Math.max(lo,av/(av-bv));else if(bv<0)hi=Math.min(hi,av/(av-bv));
            }
            if(lo>hi)continue;
            for(int endpoint=0;endpoint<2;endpoint++) {
                double t=endpoint==0?lo:hi,w=corners[a+3]+t*(corners[b+3]-corners[a+3]);if(w<=1e-8)continue;
                double x=(corners[a]+t*(corners[b]-corners[a]))/w,y=(corners[a+1]+t*(corners[b+1]-corners[a+1]))/w;
                x=(x+1)*viewport[2]/2+viewport[0];y=viewport[3]-(y+1)*viewport[3]/2-viewport[1];
                minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
            }
        }
        minX=Math.max(0,minX);minY=Math.max(0,minY);maxX=Math.min(viewport[2],maxX);maxY=Math.min(viewport[3],maxY);
        if(!Double.isFinite(minX)||maxX<=minX||maxY<=minY)return false;
        result[0]=minX;result[1]=minY;result[2]=maxX;result[3]=maxY;return true;
    }
    public static boolean point(double x,double y,double z,double[] matrix,int[] viewport,double[] result) {
        double cx=matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12];
        double cy=matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13];
        double cz=matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14];
        double w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
        if(!Double.isFinite(cx)||!Double.isFinite(cy)||!Double.isFinite(cz)||!Double.isFinite(w)||w<=1e-8)return false;
        if(cx < -w||cx>w||cy < -w||cy>w||cz < -w||cz>w)return false;
        result[0]=viewport[0]+(cx/w+1)*viewport[2]/2;
        result[1]=viewport[3]-viewport[1]-(cy/w+1)*viewport[3]/2;
        result[2]=(cz/w+1)/2;return true;
    }
}
