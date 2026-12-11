package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

public class C_85125467 {
    public int f_92999450,f_99054304,f_24716782,f_64784750,f_00173992;
    public String f_35112386;
    public boolean f_89460239=true,f_59331544=true;
    public C_85125467(int id,int x,int y,int width,int height,String label){this.f_92999450=id;this.f_99054304=x;this.f_24716782=y;this.f_64784750=width;this.f_00173992=height;this.f_35112386=label;}
    public static class Shadow extends C_85125467 {
        public int f_92999450=999,f_99054304=999,f_24716782=999,f_64784750=999,f_00173992=999;
        public String f_35112386="Shadow fields";
        public boolean f_89460239=false,f_59331544=false;
        public Shadow(){super(1,20,20,200,20,"Done");}
    }
    private static void checkThread(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("GUI buttons read off the client thread");}
    private static class CheckedList extends ArrayList<Object> {
        public int size(){checkThread();return super.size();}
        public Iterator<Object> iterator(){checkThread();return super.iterator();}
    }
    private static class ChangingList extends CheckedList {
        public Iterator<Object> iterator(){
            Iterator<Object> rows=super.iterator();
            if(System.getProperty("catfood.fixture.buttonMode","").equals("list-changed"))Minecraft.f_33079084.f_70816363.f_78519977=new ArrayList<Object>();
            else Minecraft.f_33079084.f_70816363=null;
            return rows;
        }
    }
    public static List<Object> fixtureButtons(){
        String mode=System.getProperty("catfood.fixture.buttonMode","");
        if(mode.equals("null-list"))return null;
        List<Object> rows=mode.equals("list-changed")||mode.equals("screen-changed")?new ChangingList():new CheckedList();
        if(mode.equals("empty"))return rows;
        if(mode.equals("dense")||mode.equals("huge")){
            for(int i=0;i<(mode.equals("dense")?256:257);i++)rows.add(new C_85125467(i,20,i*20,200,20,"Button "+i));return rows;
        }
        C_85125467 first=mode.equals("shadowed")?new Shadow():new C_85125467(1,20,20,200,20,"Done");
        if(mode.equals("bad-bounds"))first.f_64784750=-1;
        if(mode.equals("huge-bounds"))first.f_00173992=32769;
        if(mode.equals("unicode-label"))first.f_35112386="\uD800";
        if(mode.equals("huge-label"))first.f_35112386=new String(new char[1025]).replace('\0','x');
        if(mode.equals("empty-label"))first.f_35112386="";
        rows.add(first);
        C_85125467 second=new C_85125467(mode.equals("duplicate-id")?1:2,20,50,120,20,"Options \uD83D\uDEE0");second.f_89460239=false;rows.add(second);
        C_85125467 icon=new C_85125467(-7,-10,80,20,20,null);icon.f_59331544=false;rows.add(icon);
        if(mode.equals("null-entry"))rows.add(null);
        if(mode.equals("bad-entry"))rows.add(new Object());
        return rows;
    }
}
