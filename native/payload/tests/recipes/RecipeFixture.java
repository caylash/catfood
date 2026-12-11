package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
public class RecipeFixture {
    public static String mode="";public static int clicks,crafted;
    public static class Stack extends C_88708284 {
        private C_98888256 item;private int meta;private String label;
        public Stack(String name,int meta,int count){super(false,meta);this.meta=meta;this.label=name;this.f_60602012=count;item=new C_98888256(false);C_98888256.f_01608225.fixtureRegister(item,name.equals("minecraft:stick")?280:name.equals("minecraft:planks")?5:12000,name);}
        public C_98888256 m_23235460(){return item;}
        public int m_30227787(){client();return meta;}
        public String m_33380262(){client();if(mode.equals("bad-name"))return "\uD800";if(mode.equals("text-budget"))return new String(new char[4096]).replace('\0','x');return label;}
        public Stack copy(int count){return new Stack(label,meta,count);}
    }
    public static class Dynamic implements C_30892219 {
        private C_88708284 result;public Dynamic(C_88708284 result){this.result=result;}
        public C_88708284 m_66362834(){client();if(mode.equals("broken"))throw new IllegalStateException("Recipe callback failed");return result;}
    }
    public static void client(){if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Recipe read off client thread");}
    public static boolean forge(){try{Class.forName("net.minecraftforge.oredict.ShapedOreRecipe");return true;}catch(ClassNotFoundException ignored){return false;}}
    public static C_30892219 shapedOre(int w,int h,Object[] cells,C_88708284 output,boolean mirror){try{return (C_30892219)Class.forName("net.minecraftforge.oredict.ShapedOreRecipe").getConstructor(int.class,int.class,Object[].class,C_88708284.class,boolean.class).newInstance(w,h,cells,output,mirror);}catch(Exception e){throw new IllegalStateException(e);}}
    public static C_30892219 shapelessOre(java.util.List<Object> cells,C_88708284 output){try{return (C_30892219)Class.forName("net.minecraftforge.oredict.ShapelessOreRecipe").getConstructor(java.util.List.class,C_88708284.class).newInstance(cells,output);}catch(Exception e){throw new IllegalStateException(e);}}
    public static void seed(){
        C_88708284 wood=new Stack("minecraft:planks",32767,64),stick=new Stack("minecraft:stick",0,4),a=new Stack("mod:a",0,1),b=new Stack("mod:b",0,1),out=new Stack("mod:widget",3,2);
        java.util.List<C_30892219> list=new java.util.ArrayList<C_30892219>();
        list.add(new C_55756098(1,2,new C_88708284[]{wood,wood},stick));
        list.add(new C_84171032(out,java.util.Arrays.asList(a,b)));
        list.add(new C_55756098(2,2,new C_88708284[]{a,null,null,b},out));
        if(forge()){list.add(shapedOre(2,1,new Object[]{java.util.Arrays.asList(a,b),a},out,false));
        list.add(shapelessOre(java.util.Arrays.<Object>asList(java.util.Arrays.asList(a,b),a),out));}
        list.add(new Dynamic(out));list.add(new Dynamic(null));list.add(new C_55756098.Custom(out));
        C_55756098 dynamic=new C_55756098(1,1,new C_88708284[]{a},out);dynamic.f_97412240=true;list.add(dynamic);
        C_70737137.instance.recipes=list;
    }
    public static void change(){
        Minecraft game=Minecraft.m_20213497();
        if(mode.equals("player-change")){mode="";game.f_28396371=new C_57778754();}
        if(mode.equals("world-change")){mode="";game.f_28396371.f_94306729=new C_64041439();}
        if(mode.equals("manager-change")){mode="";C_70737137.instance=new C_70737137();seed();}
        if(mode.equals("list-change")){mode="";C_70737137.instance.recipes=new java.util.ArrayList<C_30892219>(C_70737137.instance.recipes);}
        if(mode.equals("entry-change")){mode="";C_70737137.instance.recipes.set(0,new Dynamic(new Stack("mod:new",0,1)));}
        if(mode.equals("registry-change")){mode="";C_98888256.f_01608225=new C_80713356();}
    }
    public static void craftScreen(){
        Minecraft game=Minecraft.m_20213497();if(game.f_28396371==null)game.f_28396371=new C_57778754();
        game.f_70816363=new C_85589673(game.f_28396371);C_46053237 container=new C_46053237();container.f_66294390=0;container.f_84566804.clear();
        for(int i=0;i<45;i++)container.f_84566804.add(new C_12356698(i,null));container.f_84566804.get(9).fixtureSet(new Stack("minecraft:planks",2,8));
        ((C_87711245)game.f_70816363).f_76651046=container;game.f_28396371.f_25936683=container;game.f_28396371.f_29439708.fixtureCursor=null;clicks=crafted=0;
    }
    public static C_88708284 click(int window,int id,int button,int action,C_40996800 player){
        client();clicks++;C_46053237 c=player.f_25936683;C_12356698 slot=c.f_84566804.get(id);C_88708284 cursor=player.f_29439708.fixtureCursor,at=slot.m_96527510();
        if(window!=0||c.f_66294390!=window)throw new IllegalArgumentException("Wrong crafting window");
        if(action==1&&id==0&&at!=null){c.f_84566804.get(10).fixtureSet(at);slot.fixtureSet(null);c.f_84566804.get(1).fixtureSet(null);c.f_84566804.get(3).fixtureSet(null);crafted+=at.f_60602012;return null;}
        if(action!=0)throw new IllegalArgumentException("Unexpected crafting action");
        if(button==0){slot.fixtureSet(cursor);player.f_29439708.fixtureCursor=at;}
        else if(button==1&&cursor instanceof Stack&&at==null){slot.fixtureSet(((Stack)cursor).copy(1));if(--cursor.f_60602012==0)player.f_29439708.fixtureCursor=null;}
        else throw new IllegalArgumentException("Unexpected crafting click");
        if(c.f_84566804.get(1).m_96527510()!=null&&c.f_84566804.get(3).m_96527510()!=null)c.f_84566804.get(0).fixtureSet(new Stack("minecraft:stick",0,4));
        return null;
    }
    public static String command(String line)throws Exception {
        Minecraft game=Minecraft.m_20213497();return (String)game.m_34545824((java.util.concurrent.Callable<Object>)()->{
            if(line.equals("audit"))return clicks+" "+crafted;
            if(!line.startsWith("mode:"))throw new IllegalArgumentException(line);mode=line.substring(5);seed();
            java.util.List<C_30892219> list=C_70737137.instance.recipes;C_55756098 first=(C_55756098)list.get(0);C_84171032 second=(C_84171032)list.get(1);
            if(mode.equals("empty"))list.clear();
            if(mode.equals("null-list"))C_70737137.instance.recipes=null;
            if(mode.equals("null-entry"))list.set(0,null);
            if(mode.equals("bad-grid"))first.f_28520497=4;
            if(mode.equals("bad-length"))first.f_39868388=3;
            if(mode.equals("empty-grid"))java.util.Arrays.fill(first.f_56782558,null);
            if(mode.equals("null-shapeless"))second.f_53450098=null;
            if(mode.equals("null-ingredient"))second.f_53450098=java.util.Arrays.asList((C_88708284)null);
            if(mode.equals("dense-ingredients"))second.f_53450098=java.util.Collections.nCopies(10,first.result);
            if(mode.equals("zero-output"))first.result.f_60602012=0;
            if(mode.equals("bad-id"))first.result=new Stack("invalid",0,1);
            if(mode.equals("empty-ore"))list.set(0,shapelessOre(java.util.Arrays.<Object>asList(new java.util.ArrayList<Object>()),first.result));
            if(mode.equals("bad-option"))list.set(0,shapelessOre(java.util.Arrays.<Object>asList(java.util.Arrays.asList("not a stack")),first.result));
            if(mode.equals("dense-options"))list.set(0,shapelessOre(java.util.Arrays.<Object>asList(java.util.Collections.nCopies(257,first.result)),first.result));
            if(mode.equals("option-budget")){list.clear();Object[] cells=new Object[9];java.util.Arrays.fill(cells,java.util.Collections.nCopies(256,first.result));for(int i=0;i<4;i++)list.add(shapedOre(3,3,cells,first.result,true));}
            if(mode.equals("dense")||mode.equals("text-budget")){int size=mode.equals("dense")?65537:65;list.clear();for(int i=0;i<size;i++)list.add(new Dynamic(first.result));}
            if(mode.equals("craft")){craftScreen();}
            if(mode.equals("craft-full")){craftScreen();for(int i=10;i<45;i++)game.f_28396371.f_25936683.f_84566804.get(i).fixtureSet(new Stack("mod:full",0,64));}
            if(mode.equals("craft-cursor")){craftScreen();game.f_28396371.f_29439708.fixtureCursor=new Stack("mod:cursor",0,1);}
            if(mode.equals("craft-occupied")){craftScreen();game.f_28396371.f_25936683.f_84566804.get(1).fixtureSet(new Stack("mod:occupied",0,1));}
            if(mode.equals("craft-missing")){craftScreen();game.f_28396371.f_25936683.f_84566804.get(9).fixtureSet(null);}
            return "ok";
        }).get();
    }
}
