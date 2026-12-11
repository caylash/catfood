package net.minecraft.unmapped;
public interface C_95231345 {
    String text();
    static void fixtureClient(){if(!Thread.currentThread().getName().startsWith("Fixture "))throw new IllegalStateException("Chat component resolved off the client thread");}
    default String m_30058393(){fixtureClient();return text();}
    default String m_42269114(){fixtureClient();return "\u00a7a"+text()+"\u00a7r";}
    public static class C_25179823 {
        public static C_95231345 m_70186969(String json){fixtureClient();final String value=read(new com.google.gson.JsonParser().parse(json),0);return new C_95231345(){public String text(){return value;}};}
        private static String read(com.google.gson.JsonElement value,int depth){
            if(depth>64||value==null||value.isJsonNull())throw new IllegalArgumentException("Invalid fixture chat component");
            if(value.isJsonPrimitive())return value.getAsString();
            if(value.isJsonArray()){StringBuilder text=new StringBuilder();for(com.google.gson.JsonElement part:value.getAsJsonArray())text.append(read(part,depth+1));return text.toString();}
            com.google.gson.JsonObject object=value.getAsJsonObject();String text;
            if(object.has("text"))text=object.get("text").getAsString();
            else if(object.has("translate")){
                String key=object.get("translate").getAsString();com.google.gson.JsonArray args=object.getAsJsonArray("with");
                if(key.equals("chat.type.text"))text="<"+read(args.get(0),depth+1)+"> "+read(args.get(1),depth+1);
                else text="localized:"+key;
            }else if(object.has("score"))text=object.getAsJsonObject("score").get("value").getAsString();
            else if(object.has("selector"))text=object.get("selector").getAsString();
            else throw new IllegalArgumentException("Invalid fixture chat component");
            if(object.has("extra"))for(com.google.gson.JsonElement extra:object.getAsJsonArray("extra"))text+=read(extra,depth+1);
            return text;
        }
    }
}
