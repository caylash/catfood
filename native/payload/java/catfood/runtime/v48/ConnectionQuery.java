package catfood.runtime.v48;

import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.Callable;

/** Copies the active connection's roster or server metadata in one client task. */
public final class ConnectionQuery implements Callable<Object[]> {
    private final Object client;
    private final int query;
    private int units;
    public ConnectionQuery(Object client,int query){this.client=client;this.query=query;}
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static Method method(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Method m=owner.getMethod(name);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private String text(Object value,int limit)throws Exception {
        if(!(value instanceof String))throw new IllegalStateException("Invalid connection text");String s=(String)value;
        if(s.length()>limit||(units+=s.length())>262144)throw new IllegalStateException("Connection text limit exceeded");
        for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c==0)throw new IllegalStateException("Invalid connection text");if(Character.isHighSurrogate(c)){if(++i==s.length()||!Character.isLowSurrogate(s.charAt(i)))throw new IllegalStateException("Invalid connection Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid connection Unicode");}
        return s;
    }
    private String optional(Object value,int limit)throws Exception {return value==null?null:text(value,limit);}
    private static Field playerField,worldField,serverName,serverAddress;
    private static Method handler,server,singleplayer,roster,profile,profileId,profileName,ping,mode,modeId,modeName,display,formatted,brand;
    private static Class<?> infoType,profileType,modeType,componentType;
    private static boolean rosterPrepared,serverPrepared;
    private static synchronized void context(ClassLoader loader)throws Exception {
        if(playerField!=null)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave");
        Field p=field(game,"thePlayer","h","f_28396371"),w=field(type(loader,"net.minecraft.entity.Entity","pk","net.minecraft.unmapped.C_42232651"),"worldObj","o","f_94306729");
        handler=method(game,"getNetHandler","u","m_55181026");worldField=w;playerField=p;
    }
    private static synchronized void prepareRoster(ClassLoader loader)throws Exception {
        if(rosterPrepared)return;
        roster=method(type(loader,"net.minecraft.client.network.NetHandlerPlayClient","bcy","net.minecraft.unmapped.C_88014908"),"getPlayerInfoMap","d","m_14477822");
        infoType=type(loader,"net.minecraft.client.network.NetworkPlayerInfo","bdc","net.minecraft.unmapped.C_97147141");profileType=type(loader,"com.mojang.authlib.GameProfile");
        modeType=type(loader,"net.minecraft.world.WorldSettings$GameType","adp$a","net.minecraft.unmapped.C_06007608$C_36868821");componentType=type(loader,"net.minecraft.util.IChatComponent","eu","net.minecraft.unmapped.C_95231345");
        profile=method(infoType,"getGameProfile","a","m_15269411");ping=method(infoType,"getResponseTime","c","m_77971615");mode=method(infoType,"getGameType","b","m_10134581");display=method(infoType,"getDisplayName","k","m_93267006");
        profileId=method(profileType,"getId");profileName=method(profileType,"getName");modeId=method(modeType,"getID","a","m_96727339");modeName=method(modeType,"getName","b","m_51006294");formatted=method(componentType,"getFormattedText","d","m_42269114");
        rosterPrepared=true;
    }
    private static synchronized void prepareServer(ClassLoader loader)throws Exception {
        if(serverPrepared)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave"),data=type(loader,"net.minecraft.client.multiplayer.ServerData","bde","net.minecraft.unmapped.C_91543234");
        server=method(game,"getCurrentServerData","D","m_73689431");singleplayer=method(game,"isSingleplayer","F","m_10057689");
        serverName=field(data,"serverName","a","f_20279990");serverAddress=field(data,"serverIP","b","f_01631523");brand=method(type(loader,"net.minecraft.client.entity.EntityPlayerSP","bew","net.minecraft.unmapped.C_57778754"),"getClientBrand","w","m_91382817");
        serverPrepared=true;
    }
    private void check(Object player,Object world,Object connection)throws Exception {
        if(playerField.get(client)!=player||worldField.get(player)!=world||handler.invoke(client)!=connection)throw new IllegalStateException("Minecraft connection changed during the query");
    }
    public Object[] call()throws Exception {
        ClassLoader loader=client.getClass().getClassLoader();context(loader);
        Object player=playerField.get(client);if(player==null)return null;Object world=worldField.get(player);if(world==null)return null;
        Object connection=handler.invoke(client);if(connection==null){check(player,world,null);return null;}
        Object[] result;
        if(query==0){
            prepareRoster(loader);Object raw=roster.invoke(connection);
            if(!(raw instanceof Collection))throw new IllegalStateException("Invalid tab-list collection");Collection<?> list=(Collection<?>)raw;
            if(list.size()<0||list.size()>4096)throw new IllegalStateException("Tab-list limit exceeded (4096)");
            TreeMap<String,Object[]> rows=new TreeMap<String,Object[]>();
            for(Object entry:list){
                if(rows.size()>=4096||!infoType.isInstance(entry))throw new IllegalStateException("Invalid tab-list entry");
                Object account=profile.invoke(entry);if(!profileType.isInstance(account))throw new IllegalStateException("Invalid tab-list profile");
                Object id=profileId.invoke(account);if(!(id instanceof UUID))throw new IllegalStateException("Invalid tab-list UUID");
                String uuid=text(id.toString(),36),name=text(profileName.invoke(account),256);Object gameMode=mode.invoke(entry),label=display.invoke(entry);
                if(gameMode!=null&&!modeType.isInstance(gameMode)||label!=null&&!componentType.isInstance(label))throw new IllegalStateException("Invalid tab-list metadata");
                Object[] row={uuid,name,label==null?null:text(formatted.invoke(label),4096),ping.invoke(entry),gameMode==null?null:text(modeName.invoke(gameMode),64),gameMode==null?null:modeId.invoke(gameMode)};
                if(rows.put(uuid,row)!=null)throw new IllegalStateException("Duplicate tab-list UUID");
            }
            result=rows.values().toArray(new Object[rows.size()][]);
        }else{
            prepareServer(loader);boolean local=Boolean.TRUE.equals(singleplayer.invoke(client));Object data=server.invoke(client);
            result=new Object[]{Boolean.valueOf(local),local||data==null?null:optional(serverAddress.get(data),1024),local||data==null?null:optional(serverName.get(data),256),optional(brand.invoke(player),256)};
            if(server.invoke(client)!=data||Boolean.TRUE.equals(singleplayer.invoke(client))!=local)throw new IllegalStateException("Minecraft server changed during the query");
        }
        check(player,world,connection);return result;
    }
}
