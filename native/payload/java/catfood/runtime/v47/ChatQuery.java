package catfood.runtime.v47;

import java.lang.reflect.*;
import java.nio.*;
import java.nio.charset.*;
import java.util.*;
import java.util.concurrent.Callable;

/** Drains copied chat packets and resolves components with Minecraft's serializer/localization. */
public final class ChatQuery implements Callable<Object[]> {
    private final Object client,bridge;
    public ChatQuery(Object client,Object bridge){this.client=client;this.bridge=bridge;}
    private Class<?> type(String... names) throws Exception {for(String name:names)try{return Class.forName(name,false,client.getClass().getClassLoader());}catch(ClassNotFoundException ignored){}throw new ClassNotFoundException(names[0]);}
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}throw new NoSuchMethodException(named);}
    private static String text(Object value,int maximum) {
        if(!(value instanceof String))throw new IllegalStateException("Invalid chat text");String text=(String)value;if(text.length()>maximum)throw new IllegalStateException("Chat text limit exceeded");
        for(int i=0;i<text.length();i++){char c=text.charAt(i);if(c==0)throw new IllegalStateException("Invalid chat text");if(Character.isHighSurrogate(c)){if(++i==text.length()||!Character.isLowSurrogate(text.charAt(i)))throw new IllegalStateException("Invalid chat Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid chat Unicode");}return text;
    }
    private static Class<?> component;
    private static Method parse,plain,formatted;
    private static boolean prepared;
    private void prepare()throws Exception {synchronized(ChatQuery.class){if(prepared)return;
        component=type("net.minecraft.util.IChatComponent","eu","net.minecraft.unmapped.C_95231345");
        parse=method(type("net.minecraft.util.IChatComponent$Serializer","eu$a","net.minecraft.unmapped.C_95231345$C_25179823"),"jsonToComponent","a","m_70186969",String.class);
        plain=method(component,"getUnformattedText","c","m_30058393");formatted=method(component,"getFormattedText","d","m_42269114");
        prepared=true;
    }}
    public Object[] call() throws Exception {
        Object[] status=(Object[])bridge.getClass().getMethod("status").invoke(bridge);if(status[7]!=null)throw new IllegalStateException(status[7].toString());
        Object[] drained=(Object[])bridge.getClass().getMethod("drain",int.class).invoke(bridge,16);Object[] events=(Object[])drained[0];ArrayList<Object[]> rows=new ArrayList<Object[]>();int skipped=0,units=0;
        if(events.length>0)prepare();
        for(Object event:events){
            Object[] row=(Object[])event;
            if(Boolean.TRUE.equals(row[5]))continue;
            try{
                if(Boolean.TRUE.equals(row[4])||!(row[3] instanceof byte[]))throw new IllegalStateException("Chat payload unavailable");byte[] data=(byte[])row[3];int size=0,offset=0;
                for(int i=0;;i++){if(i==5||offset>=data.length)throw new IllegalStateException("Invalid chat length");int value=data[offset++]&255;if(i==4&&(value&0xf0)!=0)throw new IllegalStateException("Invalid chat length");size|=(value&127)<<(i*7);if((value&128)==0)break;}
                if(size<0||size>65536||offset+size+1!=data.length)throw new IllegalStateException("Invalid chat packet");int position=data[data.length-1]&255;if(position>2)throw new IllegalStateException("Invalid chat kind");
                String json=text(StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(data,offset,size)).toString(),65536);
                Object value=parse.invoke(null,json);if(!component.isInstance(value))throw new IllegalStateException("Invalid chat component");
                String unformatted=text(plain.invoke(value),32768),styled=text(formatted.invoke(value),32768);int sizeUnits=json.length()+unformatted.length()+styled.length();if(units+sizeUnits>262144)throw new IllegalStateException("Chat batch text limit exceeded");units+=sizeUnits;
                rows.add(new Object[]{unformatted,styled,json,Integer.valueOf(position),row[6],row[7],row[8]});
            }catch(Exception ignored){skipped++;}
        }
        return new Object[]{rows.toArray(new Object[rows.size()][]),drained[1],Integer.valueOf(skipped)};
    }
}
