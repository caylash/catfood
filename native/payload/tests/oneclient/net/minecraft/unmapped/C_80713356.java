package net.minecraft.unmapped;
public class C_80713356 {
    private final java.util.IdentityHashMap<Object,String> names=new java.util.IdentityHashMap<>();
    private final java.util.IdentityHashMap<Object,Integer> ids=new java.util.IdentityHashMap<>();
    public void fixtureRegister(Object item,int id,String name){names.put(item,name);ids.put(item,id);}
    public Object m_55287479(Object item){
        if(System.getProperty("catfood.fixture.itemMode","").equals("broken"))throw new IllegalStateException("Fixture registry failed");
        return names.get(item);
    }
    public java.util.Set<Object> m_71903807(){return new java.util.HashSet<Object>(names.values());}
    public Object m_65457132(Object key){for(java.util.Map.Entry<Object,String> entry:names.entrySet())if(entry.getValue().equals(key.toString()))return entry.getKey();return null;}
    public int m_71125592(Object value){return fixtureId(value);}
    public int fixtureId(Object item){Integer id=ids.get(item);return id==null?-1:id;}
}
