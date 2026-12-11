package catfood.runtime.v24;
import catfood.runtime.v22.CameraSnapshot;
import catfood.runtime.v22.Projection;
import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.concurrent.Callable;

/** Both projection modes use the same captured camera and clipping implementation. */
public final class ProjectionQuery implements Callable<double[]> {
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final double[] coordinates;
    private final boolean boxes;
    public ProjectionQuery(Object client,Field playerField,Object player,Field worldField,Object world,double[] coordinates,boolean boxes){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.coordinates=coordinates;this.boxes=boxes;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    public double[] call() throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world)throw new IllegalStateException("Minecraft player or world changed before the projection query ran");
        int inputStride=boxes?6:3,outputStride=boxes?5:4;
        if(coordinates==null||coordinates.length>128*inputStride||coordinates.length%inputStride!=0)throw new IllegalArgumentException("Invalid projection coordinate array");
        double[] camera=CameraSnapshot.read(client);if(camera==null)return null;
        double[] matrix=Arrays.copyOfRange(camera,5,21),screen=new double[4],corners=boxes?new double[32]:null,box=boxes?new double[6]:null;
        double[] result=new double[2+coordinates.length/inputStride*outputStride];
        int[] viewport={0,0,(int)camera[0],(int)camera[1]};result[0]=viewport[2];result[1]=viewport[3];
        for(int i=0;i<coordinates.length/inputStride;i++){
            int at=i*inputStride;boolean visible;
            if(boxes){
                for(int axis=0;axis<6;axis++)box[axis]=coordinates[at+axis]-camera[2+axis%3];
                visible=Projection.box(box,matrix,viewport,corners,screen);
            }else visible=Projection.point(coordinates[at]-camera[2],coordinates[at+1]-camera[3],coordinates[at+2]-camera[4],matrix,viewport,screen);
            if(visible){result[2+i*outputStride]=1;System.arraycopy(screen,0,result,3+i*outputStride,outputStride-1);}
        }
        return result;
    }
}
