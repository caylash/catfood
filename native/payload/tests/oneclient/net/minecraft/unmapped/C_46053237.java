package net.minecraft.unmapped;

public class C_46053237 {
    public static class Shadow extends C_46053237 {
        private int f_66294390=-1;
        private java.util.List<C_12356698> f_84566804=null;
    }
    private C_12356698 slot(int id,C_88708284 item){
        if(Boolean.getBoolean("catfood.fixture.containerActions"))id=f_84566804.size();
        return System.getProperty("catfood.fixture.containerMode","").equals("shadowed")?new C_12356698.Shadow(id,item):new C_12356698(id,item);
    }
    public int f_66294390=Boolean.getBoolean("catfood.fixture.zeroState")?0:7;
    public java.util.List<C_12356698> f_84566804=new java.util.ArrayList<>();
    public C_46053237(){
        String mode=System.getProperty("catfood.fixture.containerMode","");
        if(mode.equals("negative-window"))f_66294390=-1;
        if(mode.equals("empty"))return;
        if(mode.equals("dense")||mode.equals("huge")){
            for(int i=0;i<(mode.equals("huge")?129:128);i++)f_84566804.add(new C_12356698(i,new C_88708284()));
            return;
        }
        C_88708284 first=mode.equals("shadowed")?new C_88708284.Shadow(false,7):new C_88708284();if(mode.equals("negative-count"))first.f_60602012=-1;
        boolean empty=Boolean.getBoolean("catfood.fixture.zeroState");
        f_84566804.add(slot(mode.equals("negative-slot")?-1:0,empty?null:first));
        f_84566804.add(slot(mode.equals("duplicate")?0:5,null));
        f_84566804.add(slot(9,empty?null:mode.equals("shadowed")?new C_88708284.Shadow(true,17):new C_88708284(true,17)));
        if(mode.equals("null-slot"))f_84566804.add(null);
        if(System.getProperty("catfood.fixture.clickMode","").equals("inconsistent"))f_84566804.get(0).f_00184299=99;
    }
}
