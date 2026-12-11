package net.minecraft.unmapped;
public class C_95503740 {
    private final C_39524089 f_60912233=new C_39524089();
    private final java.util.Map<C_53396390,Long> playing=new java.util.IdentityHashMap<C_53396390,Long>();
    public int played,stopped;
    public float volume,pitch;
    public C_95503740(){f_60912233.entries.put(new C_22168528("minecraft:random.click"),new Object());f_60912233.entries.put(new C_22168528("catfoodtest:chime"),new Object());}
    public Object m_94760620(C_22168528 key){ResourceFixture.client();return f_60912233.entries.get(key);}
    public void m_76360080(C_53396390 sound) throws Exception {ResourceFixture.client();C_70106630 record=(C_70106630)sound;volume=record.volume;pitch=record.pitch;playing.put(sound,System.nanoTime());played++;java.util.concurrent.CountDownLatch gate=ResourceFixture.playGate;if(gate!=null)gate.await();if(ResourceFixture.failPlay){ResourceFixture.failPlay=false;throw new IllegalStateException("Fixture play failed after start");}}
    public void m_46369840(C_53396390 sound){ResourceFixture.client();if(playing.remove(sound)!=null)stopped++;}
    public boolean m_92956382(C_53396390 sound){ResourceFixture.client();Long start=playing.get(sound);return start!=null&&(ResourceFixture.hold||System.nanoTime()-start<350000000L);}
    public int active(){return playing.size();}
    public void add(String key){f_60912233.entries.put(new C_22168528(key),new Object());}
}
