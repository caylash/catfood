package catfood.runtime.v51;

import java.lang.reflect.*;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.regex.*;

/** Reads display settings or localized text on the client thread, including at menus. */
public final class DisplayQuery implements Callable<Object> {
    private final Object client;
    private final String key;
    private final Object[] args;
    public DisplayQuery(Object client,String key,Object[] args){this.client=client;this.key=key;this.args=args;}
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Field field(Class<?> owner,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    private static String text(Object value,int limit)throws Exception {
        if(!(value instanceof String))throw new IllegalStateException("Invalid display text");String s=(String)value;
        if(s.length()>limit)throw new IllegalStateException("Display text limit exceeded");
        for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c==0)throw new IllegalStateException("Invalid display text");if(Character.isHighSurrogate(c)){if(++i==s.length()||!Character.isLowSurrogate(s.charAt(i)))throw new IllegalStateException("Invalid display Unicode");}else if(Character.isLowSurrogate(c))throw new IllegalStateException("Invalid display Unicode");}
        return s;
    }
    private static Field settings,fov,gamma,scale,language,unicode,hidden,perspective,locale,properties;
    private static Method format;
    private static synchronized void prepareSettings(ClassLoader loader)throws Exception {
        if(settings!=null)return;
        Class<?> game=type(loader,"net.minecraft.client.Minecraft","ave"),options=type(loader,"net.minecraft.client.settings.GameSettings","avh","net.minecraft.unmapped.C_76792751");
        Field root=field(game,"gameSettings","t","f_58088711");
        fov=field(options,"fovSetting","aI","f_24379561");gamma=field(options,"gammaSetting","aJ","f_38408446");scale=field(options,"guiScale","aL","f_16434998");language=field(options,"language","aN","f_30640995");
        unicode=field(options,"forceUnicodeFont","aO","f_57743530");hidden=field(options,"hideGUI","aA","f_06955029");perspective=field(options,"thirdPersonView","aB","f_33865429");settings=root;
    }
    private static synchronized void prepareLocale(ClassLoader loader)throws Exception {
        if(format!=null)return;
        Class<?> i18n=type(loader,"net.minecraft.client.resources.I18n","bnq","net.minecraft.unmapped.C_38554624"),data=type(loader,"net.minecraft.client.resources.Locale","bnt","net.minecraft.unmapped.C_88121482");
        locale=field(i18n,"i18nLocale","a","f_49683873");properties=field(data,"properties","a","f_70417737");
        for(String name:new String[]{"format","a","m_54126296"})try{Method m=i18n.getDeclaredMethod(name,String.class,Object[].class);m.setAccessible(true);format=m;return;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException("I18n.format");
    }
    private static final Pattern TOKEN=Pattern.compile("%(?:(\\d+)\\$)?[-#+ 0,(<]*(\\d+)?(?:\\.(\\d+))?[tT]?[a-zA-Z%]");
    private static void boundedFormat(String template)throws Exception {
        int tokens=0;
        for(int i=0;i<template.length();i++)if(template.charAt(i)=='%'){
            Matcher m=TOKEN.matcher(template).region(i,template.length());
            if(++tokens>32||!m.lookingAt())throw new IllegalStateException("Unsupported or excessive translation placeholders");
            for(int group=1;group<=3;group++){String digits=m.group(group);if(digits!=null&&(digits.length()>4||Integer.parseInt(digits)>(group==1?16:4096)))throw new IllegalStateException("Translation format limit exceeded");}
            i=m.end()-1;
        }
    }
    public Object call()throws Exception {
        ClassLoader loader=client.getClass().getClassLoader();
        if(key==null){
            prepareSettings(loader);Object value=settings.get(client);if(value==null)return null;
            float f=fov.getFloat(value),g=gamma.getFloat(value);int s=scale.getInt(value),p=perspective.getInt(value);
            if(Float.isNaN(f)||Float.isInfinite(f)||Float.isNaN(g)||Float.isInfinite(g)||s<0||p<0||p>2)throw new IllegalStateException("Invalid display settings");
            Object[] result={Float.valueOf(f),Float.valueOf(g),Integer.valueOf(s),text(language.get(value),64),Boolean.valueOf(unicode.getBoolean(value)),Boolean.valueOf(hidden.getBoolean(value)),Integer.valueOf(p)};
            if(settings.get(client)!=value)throw new IllegalStateException("Minecraft settings changed during the query");return result;
        }
        prepareLocale(loader);text(key,256);
        if(args==null||args.length>16)throw new IllegalStateException("Translation argument limit exceeded");
        for(Object arg:args)if(arg instanceof String)text(arg,1024);else if(!(arg instanceof Boolean)&&!(arg instanceof Long)&&!(arg instanceof Double))throw new IllegalStateException("Invalid translation argument");else if(arg instanceof Double&&(((Double)arg).isNaN()||((Double)arg).isInfinite()))throw new IllegalStateException("Invalid translation number");
        Object current=locale.get(null);if(current==null)return null;Object raw=properties.get(current);
        if(!(raw instanceof Map))throw new IllegalStateException("Invalid language resources");Map<?,?> entries=(Map<?,?>)raw;
        if(!entries.containsKey(key))return null;
        String template=text(entries.get(key),4096);boundedFormat(template);
        String result=text(format.invoke(null,key,args),16384);
        if(locale.get(null)!=current||properties.get(current)!=raw||!template.equals(entries.get(key)))throw new IllegalStateException("Minecraft language changed during the query");
        return result;
    }
}
