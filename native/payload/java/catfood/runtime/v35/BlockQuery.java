package catfood.runtime.v35;
import catfood.runtime.v26.EntityTypes;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Map;
import java.util.concurrent.Callable;

/** Copies block details on the client thread; property serialization is opt-in. */
public final class BlockQuery implements Callable<Object[]> {
    private static Constructor<?> position;
    private static Method loaded,state,block,id,metadata,name,properties,propertyName,propertyValue;
    private static Class<?> stateType,propertyType;
    private final Object client,player,world;
    private final Field playerField,worldField;
    private final int x,y,z;
    private final boolean includeProperties;
    public BlockQuery(Object client,Field playerField,Object player,Field worldField,Object world,int x,int y,int z,boolean includeProperties){
        this.client=client;this.playerField=playerField;this.player=player;this.worldField=worldField;this.world=world;this.x=x;this.y=y;this.z=z;this.includeProperties=includeProperties;
        playerField.setAccessible(true);worldField.setAccessible(true);
    }
    private static Class<?> type(ClassLoader loader,String... names) throws ClassNotFoundException {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Method method(Class<?> owner,String named,String vanilla,String one,Class<?>... args) throws Exception {
        for(String name:new String[]{named,vanilla,one})try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(named);
    }
    private static synchronized void prepare(ClassLoader loader,boolean detail) throws Exception {
        if(position==null){
            Class<?> nextStateType=type(loader,"net.minecraft.block.state.IBlockState","alz","net.minecraft.unmapped.C_15815210");
            Class<?> worldType=type(loader,"net.minecraft.world.World","adm","net.minecraft.unmapped.C_64041439");
            Class<?> posType=type(loader,"net.minecraft.util.BlockPos","cj","net.minecraft.unmapped.C_32594356");
            Class<?> blockType=type(loader,"net.minecraft.block.Block","afh","net.minecraft.unmapped.C_81592558");
            Method nextLoaded=method(worldType,"isBlockLoaded","a","m_22523433",posType,boolean.class);
            Method nextState=method(worldType,"getBlockState","p","m_77852500",posType);
            Method nextBlock=method(nextStateType,"getBlock","c","m_41958956");
            Method nextId=method(blockType,"getIdFromBlock","a","m_63461719",blockType);
            Method nextMeta=method(blockType,"getMetaFromState","c","m_14593609",nextStateType);
            Method nextName=method(blockType,"getUnlocalizedName","a","m_44446722");
            Constructor<?> nextPosition=posType.getConstructor(int.class,int.class,int.class);
            loaded=nextLoaded;state=nextState;block=nextBlock;id=nextId;metadata=nextMeta;name=nextName;stateType=nextStateType;position=nextPosition;
        }
        if(detail&&propertyType==null){
            Class<?> nextType=type(loader,"net.minecraft.block.properties.IProperty","amo","net.minecraft.unmapped.C_35946071");
            Method nextProperties=method(stateType,"getProperties","b","m_74675380");
            Method nextName=method(nextType,"getName","a","m_22168822"),nextValue=method(nextType,"getName","a","m_58167554",Comparable.class);
            properties=nextProperties;propertyName=nextName;propertyValue=nextValue;propertyType=nextType;
        }
    }
    private static String text(Object value,int limit,String label){
        if(!(value instanceof String)||((String)value).isEmpty()||((String)value).length()>limit)throw new IllegalStateException("Invalid block property "+label);
        String text=(String)value;
        for(int i=0;i<text.length();i++)if(Character.isISOControl(text.charAt(i)))throw new IllegalStateException("Invalid block property "+label);
        return text;
    }
    private void checkContext(String phase) throws Exception {
        if(playerField.get(client)!=player)throw new IllegalStateException("Minecraft player changed "+phase);
        if(worldField.get(player)!=world)throw new IllegalStateException("Minecraft world changed "+phase);
    }
    public Object[] call() throws Exception {
        checkContext("before the block query ran");
        prepare(client.getClass().getClassLoader(),includeProperties);
        Object pos=position.newInstance(x,y,z);
        if(!Boolean.TRUE.equals(loaded.invoke(world,pos,false))){checkContext("during the block query");return null;}
        Object current=state.invoke(world,pos),value=current==null?null:block.invoke(current);
        if(value==null)throw new IllegalStateException("Could not read block state");
        int blockId=((Number)id.invoke(null,value)).intValue(),meta=((Number)metadata.invoke(value,current)).intValue();
        String label=(String)name.invoke(value),registry=EntityTypes.block(value);
        if(label==null)throw new IllegalStateException("Could not read block name");
        String[][] copied=null;
        if(includeProperties){
            Object raw=properties.invoke(current);
            if(!(raw instanceof Map)||((Map<?,?>)raw).size()>64)throw new IllegalStateException("Invalid block property map");
            ArrayList<String[]> rows=new ArrayList<>();HashSet<String> keys=new HashSet<>();
            for(Map.Entry<?,?> entry:((Map<?,?>)raw).entrySet()){
                if(rows.size()==64||entry==null||!propertyType.isInstance(entry.getKey())||!(entry.getValue() instanceof Comparable))throw new IllegalStateException("Invalid block property entry");
                String key=text(propertyName.invoke(entry.getKey()),256,"name"),serialized=text(propertyValue.invoke(entry.getKey(),entry.getValue()),1024,"value");
                if(!keys.add(key))throw new IllegalStateException("Duplicate block property name");
                rows.add(new String[]{key,serialized});
            }
            copied=rows.toArray(new String[rows.size()][]);
        }
        checkContext("during the block query");
        return new Object[]{new int[]{blockId,meta},label,registry,copied};
    }
}
