package net.minecraft.unmapped;
import net.minecraft.client.Minecraft;
import java.util.LinkedHashMap;
import java.util.Map;

public interface C_35946071 {
    String m_22168822();
    String m_58167554(Comparable<?> value);
    class Property implements C_35946071 {
        private final String name;
        Property(String name){this.name=name;}
        public String m_22168822(){return name;}
        public String m_58167554(Comparable<?> value){
            if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Property serialized off the client thread");
            String mode=System.getProperty("catfood.fixture.propertyMode","");
            if(mode.equals("world-changed"))Minecraft.f_33079084.f_28396371.f_94306729=new C_64041439(false);
            if(mode.equals("player-changed"))Minecraft.f_33079084.f_28396371=new C_57778754();
            return value.toString();
        }
    }
    static Map<Object,Object> fixtureProperties(){
        if(!Thread.currentThread().getName().equals("Fixture Minecraft"))throw new IllegalStateException("Block properties read off the client thread");
        String mode=System.getProperty("catfood.fixture.propertyMode","");
        if(mode.equals("broken"))throw new IllegalStateException("Fixture properties failed");
        if(mode.equals("null-map"))return null;
        Map<Object,Object> map=new LinkedHashMap<>();
        if(mode.equals("empty"))return map;
        if(mode.equals("dense")||mode.equals("huge")){
            for(int i=0;i<(mode.equals("dense")?64:65);i++)map.put(new Property("property_"+i),Boolean.TRUE);return map;
        }
        if(mode.equals("modded")){map.put(new Property("mode"),"catfoodtest:crushing");map.put(new Property("energy"),1234567890123456789L);return map;}
        if(mode.equals("bad-key")){map.put(new Object(),"north");return map;}
        String key=mode.equals("empty-name")?"":mode.equals("control-name")?"bad\nname":mode.equals("unicode-name")?"\uD800":mode.equals("huge-name")?new String(new char[257]).replace('\0','a'):"facing";
        Object value=mode.equals("null-value")?null:mode.equals("bad-value")?new Object():mode.equals("empty-value")?"":mode.equals("control-value")?"bad\nvalue":mode.equals("unicode-value")?"\uD800":mode.equals("huge-value")?new String(new char[1025]).replace('\0','a'):"north";
        map.put(new Property(key),value);
        if(mode.equals("duplicate"))map.put(new Property(key),"south");
        map.put(new Property("powered"),Boolean.FALSE);map.put(new Property("age"),3);
        return map;
    }
}
