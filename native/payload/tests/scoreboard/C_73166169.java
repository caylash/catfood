package net.minecraft.unmapped;
public class C_73166169 {
    public final C_30593188 main=new C_30593188("sidebar","Fallback"),rank=new C_30593188(BoardFixture.mode.equals("empty-names")?"":"rank","\u00a7eRanked");
    public final C_97595263 red;
    public C_73166169(){red=BoardFixture.mode.equals("modded")?new C_97595263.ModTeam():new C_97595263(BoardFixture.mode.equals("empty-names")?"":"red");}
    public java.util.Collection<C_30593188> m_93565632(){
        BoardFixture.client();if(BoardFixture.mode.equals("broken"))throw new IllegalStateException("Fixture board failed");
        java.util.List<C_30593188> rows=new java.util.ArrayList<C_30593188>();if(BoardFixture.mode.equals("empty"))return rows;
        rows.add(main);rows.add(rank);
        if(BoardFixture.mode.equals("duplicate-objectives"))rows.add(main);
        if(BoardFixture.mode.equals("dense-objectives"))for(int i=0;i<128;i++)rows.add(new C_30593188("obj"+i,"title"));
        return rows;
    }
    public java.util.Collection<C_97595263> m_72794923(){
        BoardFixture.client();java.util.List<C_97595263> rows=new java.util.ArrayList<C_97595263>();if(BoardFixture.mode.equals("empty"))return rows;rows.add(red);if(BoardFixture.mode.equals("duplicate-teams"))rows.add(red);return rows;
    }
    public C_30593188 m_63794212(int slot){
        BoardFixture.client();if(BoardFixture.mode.equals("empty"))return null;
        if(BoardFixture.mode.equals("missing-objective")&&slot==0)return new C_30593188("missing","missing");
        if(slot==1)return main;if(slot==15&&!BoardFixture.mode.equals("fallback"))return rank;return null;
    }
    public C_97595263 m_42132668(String name){
        BoardFixture.client();if(BoardFixture.mode.equals("empty"))return null;if(BoardFixture.mode.equals("missing-team")&&name.equals("Alpha"))return new C_97595263("missing");
        return BoardFixture.mode.equals("empty-names")&&name.isEmpty()||name.equals("Alpha")||name.equals("Beta")||name.equals(BoardFixture.playerName())?red:null;
    }
    public java.util.Collection<C_25287165> m_58722273(C_30593188 objective){
        BoardFixture.client();java.util.List<C_25287165> rows=new java.util.ArrayList<C_25287165>();
        rows.add(new C_25287165("Alpha",12));rows.add(new C_25287165("Beta",5));rows.add(new C_25287165("#hidden",999));
        if(BoardFixture.mode.equals("empty-names"))rows.add(new C_25287165("",0));
        if(BoardFixture.mode.equals("duplicate-scores"))rows.add(new C_25287165("Alpha",1));
        if(BoardFixture.mode.equals("clip"))for(int i=0;i<20;i++)rows.add(new C_25287165("line"+i,i));
        if(BoardFixture.mode.equals("dense-scores"))for(int i=0;i<4096;i++)rows.add(new C_25287165("score"+i,i));
        if(BoardFixture.mode.equals("text-budget")){rows.clear();for(int i=0;i<4096;i++){String id=String.format("%04d",i);StringBuilder name=new StringBuilder(id);while(name.length()<256)name.append('x');rows.add(new C_25287165(name.toString(),i));}}
        rows.sort((a,b)->a.value!=b.value?Integer.compare(a.value,b.value):b.name.compareTo(a.name));return rows;
    }
}
