package catfood.runtime.v28;
import java.lang.reflect.Array;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

/** One bounded typed-NBT copier shared by stack and block-entity queries. */
public final class NbtCopy {
    private final StringBuilder output=new StringBuilder();
    private final IdentityHashMap<Object,Boolean> visiting=new IdentityHashMap<Object,Boolean>();
    private int nodes;
    private static final String[] TYPES={"end","byte","short","int","long","float","double","byte_array","string","list","compound","int_array"};
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(owner.getName()+"."+named);
    }
    private static Object read(Object tag,String named,String vanilla,String one) throws Exception {return method(tag.getClass(),named,vanilla,one).invoke(tag);}
    private void emit(String text) {
        if(text==null||text.length()>262144-output.length())throw new IllegalStateException("NBT text limit exceeded");
        output.append(text);
    }
    private void quote(String text) {
        if(text==null||text.length()>16384)throw new IllegalStateException("NBT string limit exceeded");
        emit("\"");
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);
            if(Character.isHighSurrogate(c)){
                if(i+1==text.length()||!Character.isLowSurrogate(text.charAt(i+1)))throw new IllegalStateException("Invalid NBT Unicode");
                emit(text.substring(i,i+2));i++;continue;
            }
            if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid NBT Unicode");
            if(c=='"'||c=='\\')emit("\\"+c);
            else if(c<32){String hex=Integer.toHexString(c);emit("\\u"+"0000".substring(hex.length())+hex);}
            else emit(String.valueOf(c));
        }
        emit("\"");
    }
    private void reserve(int count) {
        if(count<0||count>4096-nodes)throw new IllegalStateException("NBT node limit exceeded");
    }
    private void tag(Object tag,int depth) throws Exception {
        if(tag==null)throw new IllegalStateException("Missing NBT tag");
        if(depth>16)throw new IllegalStateException("NBT depth limit exceeded");
        reserve(1);nodes++;
        if(visiting.put(tag,Boolean.TRUE)!=null)throw new IllegalStateException("Cyclic NBT tag");
        int id=((Number)read(tag,"getId","a","m_65815168")).intValue();
        if(id<0||id>=TYPES.length)throw new IllegalStateException("Unsupported NBT tag type");
        emit("{\"type\":");quote(TYPES[id]);emit(",\"value\":");
        if(id==0)emit("null");
        else if(id>=1&&id<=4){
            long value=((Number)read(tag,"getLong","c","m_39484295")).longValue();
            if(id==1&&(value<Byte.MIN_VALUE||value>Byte.MAX_VALUE)||id==2&&(value<Short.MIN_VALUE||value>Short.MAX_VALUE)||id==3&&(value<Integer.MIN_VALUE||value>Integer.MAX_VALUE))throw new IllegalStateException("Invalid NBT integer");
            if(id==4)quote(Long.toString(value));else emit(Long.toString(value));
        }else if(id==5||id==6){
            double value=((Number)read(tag,"getDouble","g","m_75677215")).doubleValue();
            if(Double.isNaN(value)||Double.isInfinite(value))quote(Double.toString(value));else emit(Double.toString(value));
        }else if(id==7||id==11){
            Object values=read(tag,id==7?"getByteArray":"getIntArray","c",id==7?"m_28487305":"m_03787618");
            if(values==null||!(id==7?values instanceof byte[]:values instanceof int[]))throw new IllegalStateException("Invalid NBT array");
            int count=Array.getLength(values);reserve(count);nodes+=count;emit("[");
            for(int i=0;i<count;i++){if(i>0)emit(",");emit(Array.get(values,i).toString());}emit("]");
        }else if(id==8)quote((String)read(tag,"getString","a_","m_69482637"));
        else if(id==9){
            int count=((Number)read(tag,"tagCount","c","m_89439680")).intValue();reserve(count);emit("[");
            Method get=method(tag.getClass(),"get","g","m_49349353",int.class);
            for(int i=0;i<count;i++){if(i>0)emit(",");tag(get.invoke(tag,i),depth+1);}emit("]");
        }else{
            Set<?> keys=(Set<?>)read(tag,"getKeySet","c","m_02596842");
            if(keys==null)throw new IllegalStateException("Missing NBT compound keys");reserve(keys.size());
            ArrayList<String> names=new ArrayList<String>();int keyCharacters=0;
            for(Object key:keys){
                if(!(key instanceof String))throw new IllegalStateException("Invalid NBT compound key");
                if(names.size()>=4096-nodes)throw new IllegalStateException("NBT node limit exceeded");
                int length=((String)key).length();
                if(length>16384)throw new IllegalStateException("NBT string limit exceeded");
                if(length>262144-output.length()-keyCharacters)throw new IllegalStateException("NBT text limit exceeded");
                keyCharacters+=length;
                names.add((String)key);
            }
            Collections.sort(names);emit("{");Method get=method(tag.getClass(),"getTag","a","m_66736330",String.class);
            for(int i=0;i<names.size();i++){if(i>0)emit(",");String key=names.get(i);quote(key);emit(":");tag(get.invoke(tag,key),depth+1);}emit("}");
        }
        emit("}");visiting.remove(tag);
    }
    public static String readCompound(Object compound) throws Exception {
        if(compound==null)return null;
        if(((Number)read(compound,"getId","a","m_65815168")).intValue()!=10)throw new IllegalStateException("NBT root is not a compound");
        NbtCopy copy=new NbtCopy();copy.tag(compound,0);return copy.output.toString();
    }
}
