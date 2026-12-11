package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;

public class C_64041439 {
    public java.util.List<Object> f_26916838=new java.util.ArrayList<Object>();
    private final java.util.Map<String,C_40735137> fixtureTiles=new java.util.HashMap<>();
    public C_64041439(boolean fixtureEmpty){}
    public C_40735137 m_40611090(C_32594356 position){
        clientThread();if(!m_22523433(position,false))throw new IllegalStateException("Block entity query forced an unloaded chunk");
        String mode=System.getProperty("catfood.fixture.tileMode","");
        if(mode.equals("broken"))throw new IllegalStateException("Fixture block entity lookup failed");
        if(mode.equals("none")||position.m_62825721()==0)return null;
        String key=position.m_32364273()+","+position.m_62825721()+","+position.m_23514936();
        C_40735137 fixtureTile=fixtureTiles.get(key);
        if(fixtureTile==null||mode.equals("replaced")&&fixtureTile.fixtureWritten){
            C_40735137 previous=fixtureTile;
            fixtureTile=mode.equals("modded")?new C_40735137.CustomMachine(this,position):mode.equals("shadowed")?new C_40735137.Shadow(this,position):new C_40735137(this,position);
            fixtureTiles.put(key,fixtureTile);if(f_26916838!=null){f_26916838.remove(previous);f_26916838.add(fixtureTile);}
        }
        return fixtureTile;
    }
    public java.util.List<Object> f_97717459 = new java.util.ArrayList<Object>();
    public java.util.List<Object> f_51003174 = new java.util.ArrayList<Object>();
    private void remotePlayer(double z,boolean alive){
        C_40996800 remote=new C_40996800(this);remote.f_97691941=z;remote.fixtureAlive=alive;
        if(System.getProperty("catfood.fixture.playerMode","").equals("stale"))remote.f_94306729=null;
        f_51003174.add(remote);
    }
    public C_64041439() {
        if(Boolean.getBoolean("catfood.fixture.tileList")){
            String mode=System.getProperty("catfood.fixture.tileListMode","");
            if(!mode.equals("empty")){
                fixtureAddTile(12,63,-8);fixtureAddTile(13,64,-8);fixtureAddTile(11,64,-8);fixtureAddTile(12,63,120);fixtureAddTile(12,63,121);
                if(!f_26916838.isEmpty())f_26916838.add(f_26916838.get(0));f_26916838.add(null);
                C_40735137 invalid=new C_40735137(this,new C_32594356(12,63,-9));invalid.fixtureInvalidate();f_26916838.add(invalid);
                f_26916838.add(new C_40735137(new C_64041439(false),new C_32594356(12,63,-10)));
            }
            if(mode.equals("dense"))for(int i=0;i<200;i++)fixtureAddTile(12+i%10,63,-8-i/10);
            if(mode.equals("huge")){Object first=f_26916838.get(0);f_26916838.clear();f_26916838.addAll(java.util.Collections.nCopies(65537,first));}
            if(mode.equals("stale"))for(Object tile:f_26916838)if(tile instanceof C_40735137)((C_40735137)tile).fixtureInvalidate();
            if(mode.equals("bad-entry"))f_26916838.add(new Object());
            if(mode.equals("broken"))f_26916838=null;
        }
        if(Boolean.getBoolean("catfood.fixture.players")&&!System.getProperty("catfood.fixture.playerMode","").equals("empty")){
            if(System.getProperty("catfood.fixture.playerMode","").equals("dense"))for(int i=200;i>=1;i--)remotePlayer(-7.25-i*.1,true);
            else {remotePlayer(-27.25,true);remotePlayer(-17.25,true);remotePlayer(2.75,true);remotePlayer(-12.25,false);f_51003174.add(new Object());}
        }
        f_97717459.add(new C_21461336(-17.25,true));
        f_97717459.add(new C_21461336(-27.25,true));
        f_97717459.add(new C_21461336(-12.25,false));
        f_97717459.add(new C_21461336(2.75,true));
        f_97717459.add(new Object());
        f_97717459.add(new C_42232651());
        if(Boolean.getBoolean("catfood.fixture.denseMobs"))for(int i=0;i<200;i++)f_97717459.add(new C_21461336(-17.25,true));
    }
    private void fixtureAddTile(int x,int y,int z){
        String mode=System.getProperty("catfood.fixture.tileMode","");if(mode.equals("none"))return;
        C_32594356 p=new C_32594356(x,y,z);
        C_40735137 tile=mode.equals("modded")?new C_40735137.CustomMachine(this,p):mode.equals("shadowed")?new C_40735137.Shadow(this,p):new C_40735137(this,p);
        fixtureTiles.put(x+","+y+","+z,tile);f_26916838.add(tile);
    }
    public static IllegalStateException longFailure() {
        return new IllegalStateException("Expected long failure " + new String(new char[1000]).replace("\0", "\uD83D\uDC08"));
    }
    private static void clientThread() {
        if (!Thread.currentThread().getName().equals("Fixture Minecraft")) throw new IllegalStateException("World query ran off the client thread");
    }
    private void environmentRead(C_32594356 position) {
        clientThread();
        if(!m_22523433(position,false))throw new IllegalStateException("Environment read loaded a missing chunk");
        String mode=System.getProperty("catfood.fixture.environmentMode","");
        if(mode.equals("world-changed"))Minecraft.f_33079084.f_28396371.f_94306729=new C_64041439(false);
        if(mode.equals("player-changed"))Minecraft.f_33079084.f_28396371=new C_57778754();
        if(mode.equals("broken"))throw new IllegalStateException("Expected environment failure");
    }
    public C_28105876 m_25174963(C_32594356 position) {
        environmentRead(position);String mode=System.getProperty("catfood.fixture.environmentMode","");
        return mode.equals("missing-biome")?null:mode.equals("shadowed")?new C_28105876.Shadow():new C_28105876();
    }
    public int m_71898872(C_32594356 position) {
        environmentRead(position);
        if(System.getProperty("catfood.fixture.environmentMode","").equals("bad-light"))return 16;
        return Boolean.getBoolean("catfood.fixture.zeroState")||(position.m_32364273()==0&&position.m_62825721()==0&&position.m_23514936()==0)?0:15;
    }
    public boolean m_09893682(C_32594356 position) {
        return m_22523433(position,true);
    }
    public boolean m_22523433(C_32594356 position, boolean allowEmpty) {
        clientThread();
        return allowEmpty || (position.m_32364273()!=999 && !System.getProperty("catfood.fixture.worldMode", "").equals("unloaded"));
    }
    public C_15815210 m_77852500(C_32594356 position) {
        clientThread();
        if (!m_22523433(position,false)) throw new IllegalStateException("Read an unloaded position");
        String mode = System.getProperty("catfood.fixture.worldMode", "");
        if (mode.equals("broken")) throw new IllegalStateException("Expected world failure \uD83D\uDC08");
        if (mode.equals("long-error")) throw longFailure();
        boolean air = position.m_62825721()==0;
        final C_81592558 block = air ? new C_81592558(0,"tile.air") : new C_81592558.Stone();
        final int metadata = air ? 0 : 3;
        return new C_15815210() {
            public C_81592558 m_41958956() { return block; }
            public int metadata() { return metadata; }
            public java.util.Map<Object,Object> m_74675380(){return air?java.util.Collections.emptyMap():C_35946071.fixtureProperties();}
        };
    }
    private static void snapshotThread(){if(Boolean.getBoolean("catfood.fixture.worldSnapshot"))clientThread();}
    public long m_08839739() { snapshotThread(); return Boolean.getBoolean("catfood.fixture.timeOverflow") ? Long.MAX_VALUE : 4294973296L; }
    public boolean m_55681841() {
        snapshotThread();
        if(Boolean.getBoolean("catfood.fixture.brokenState"))throw new IllegalStateException("Fixture daytime read failed");
        return !Boolean.getBoolean("catfood.fixture.zeroState")&&!Boolean.getBoolean("catfood.fixture.night");
    }
    public C_57526564 m_94969461() {
        snapshotThread();
        if(Boolean.getBoolean("catfood.fixture.brokenState"))throw new IllegalStateException("Fixture difficulty read failed");
        return new C_57526564(Boolean.getBoolean("catfood.fixture.zeroState")?0:Integer.getInteger("catfood.fixture.difficulty",2));
    }
    public long m_13949261() {
        snapshotThread();
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected world time failure");
        return Boolean.getBoolean("catfood.fixture.timeOverflow") ? Long.MAX_VALUE : 8589934592L;
    }
    public boolean m_68511828() {
        snapshotThread();
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected rain failure");
        return !Boolean.getBoolean("catfood.fixture.zeroState");
    }
    public boolean m_44230367() {
        snapshotThread();
        if (Boolean.getBoolean("catfood.fixture.brokenState")) throw new IllegalStateException("Expected thunder failure");
        return false;
    }
}
