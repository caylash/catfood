package catfood.runtime.v45;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.*;
import java.util.concurrent.Callable;

/** Registry objects stay on the client thread; only bounded copies leave it. */
public final class RegistryQuery implements Callable<Object[]> {
    private final Object client;
    private final String kind,query;
    private final int limit,offset;
    public RegistryQuery(Object client,String kind,String query,int limit,int offset){this.client=client;this.kind=kind;this.query=query;this.limit=limit;this.offset=offset;}
    static Class<?> type(ClassLoader loader,String... names) throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    static Field field(Class<?> owner,String... names) throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(owner.getName()+"."+names[0]);
    }
    static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... parameters) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,parameters);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    static String text(Object value,boolean identifier) {
        if(value==null)throw new IllegalStateException("Missing registry text");
        String text=value.toString();
        if(text.length()==0||text.length()>256||identifier&&(text.indexOf(':')<=0||text.endsWith(":")))throw new IllegalStateException("Invalid registry text");
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);if(Character.isISOControl(c))throw new IllegalStateException("Invalid registry text");
            if(Character.isHighSurrogate(c)){if(++i==text.length()||!Character.isLowSurrogate(text.charAt(i)))throw new IllegalStateException("Invalid registry Unicode");}
            else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid registry Unicode");
        }
        return text;
    }
    public Object[] call() throws Exception {
        ClassLoader loader=client.getClass().getClassLoader();
        Object registry;Class<?> owner,base;
        Map<?,?> map=null;Method keys=null,get=null,id=null,name=null;Field numeric=null;
        if(kind.equals("items")||kind.equals("blocks")){
            boolean item=kind.equals("items");
            owner=item?type(loader,"net.minecraft.item.Item","zw","net.minecraft.unmapped.C_98888256"):type(loader,"net.minecraft.block.Block","afh","net.minecraft.unmapped.C_81592558");
            registry=(item?field(owner,"itemRegistry","e","f_01608225"):field(owner,"blockRegistry","c","f_83036452")).get(null);
            base=type(loader,"net.minecraft.util.RegistryNamespaced","cx","net.minecraft.unmapped.C_80713356");
            id=method(base,"getIDForObject","b","m_71125592",Object.class);
            name=item?method(owner,"getUnlocalizedName","a","m_27822537"):method(owner,"getUnlocalizedName","a","m_44446722");
        }else if(kind.equals("sounds")){
            owner=type(loader,"net.minecraft.client.Minecraft","ave");
            Object handler=method(owner,"getSoundHandler","W","m_08508000").invoke(client);
            owner=type(loader,"net.minecraft.client.audio.SoundHandler","bpz","net.minecraft.unmapped.C_95503740");
            registry=field(owner,"sndRegistry","e","f_60912233").get(handler);
            base=type(loader,"net.minecraft.util.RegistrySimple","dd","net.minecraft.unmapped.C_39524089");
        }else if(kind.equals("effects")||kind.equals("enchantments")){
            boolean effect=kind.equals("effects");
            owner=effect?type(loader,"net.minecraft.potion.Potion","pe","net.minecraft.unmapped.C_26934808"):type(loader,"net.minecraft.enchantment.Enchantment","aci","net.minecraft.unmapped.C_24720596");
            Object raw=(effect?field(owner,"field_180150_I","I","f_82050280"):field(owner,"locationEnchantments","E","f_45011914")).get(null);
            if(!(raw instanceof Map))throw new IllegalStateException("Invalid registry map");
            registry=null;base=null;map=(Map<?,?>)raw;
            numeric=effect?field(owner,"id","H","f_00979005"):field(owner,"effectId","B","f_24269289");
            name=effect?method(owner,"getName","a","m_14916878"):method(owner,"getName","a","m_27822537");
        }else throw new IllegalArgumentException("Unknown registry kind");
        Collection<?> all;
        if(map!=null)all=map.keySet();else{
            if(registry==null)throw new IllegalStateException("Registry is unavailable");
            keys=method(base,"getKeys","c","m_71903807");get=method(base,"getObject","a","m_65457132",Object.class);
            Object raw=keys.invoke(registry);if(!(raw instanceof Set))throw new IllegalStateException("Invalid registry keys");all=(Set<?>)raw;
        }
        if(all.size()>65536)throw new IllegalStateException("Registry exceeds 65536 entries");
        TreeMap<String,Object> selected=new TreeMap<String,Object>();int visited=0;
        for(Object key:all){
            if(++visited>65536)throw new IllegalStateException("Registry exceeds 65536 entries");
            String label=text(key,true);
            if(limit==0?!label.equals(query):!label.startsWith(query))continue;
            if(selected.put(label,key)!=null)throw new IllegalStateException("Duplicate registry identifier");
        }
        ArrayList<Object[]> rows=new ArrayList<Object[]>();int index=0,total=selected.size();
        for(Map.Entry<String,Object> entry:selected.entrySet()){
            if(index++<offset)continue;if(limit!=0&&rows.size()>=limit)break;
            Object value=map!=null?map.get(entry.getValue()):get.invoke(registry,entry.getValue());
            if(value==null)throw new IllegalStateException("Registry changed while copying");
            Integer number=id!=null?Integer.valueOf(((Number)id.invoke(registry,value)).intValue()):numeric!=null?Integer.valueOf(numeric.getInt(value)):null;
            if(number!=null&&number.intValue()<0)throw new IllegalStateException("Invalid registry ID");
            String label=name==null?null:text(name.invoke(value),false);
            rows.add(new Object[]{entry.getKey(),number,label});
        }
        return new Object[]{rows.toArray(new Object[rows.size()][]),Integer.valueOf(total)};
    }
}
