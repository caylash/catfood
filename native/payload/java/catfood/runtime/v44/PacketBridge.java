package catfood.runtime.v44;

import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.CancellationException;

/** Network threads use Java data only. Lua drains bounded copies on its worker. */
public final class PacketBridge implements InvocationHandler,Runnable {
    private final Object client,play,serverbound,clientbound,listener,protocolKey;
    private final Class<?> channelType,pipelineType,handlerType,contextType,promiseType,futureType,bufferType,packetType,packetBufferType,referenceType;
    private final Method getHandler,packetFactory,packetId,readPacket,writePacket,bufferFactory;
    private final Method channelActive,protocolAttribute,attributeValue;
    private final Field managerField,channelField;
    private final Constructor<?> bufferConstructor;
    private static final java.util.concurrent.atomic.AtomicLong names=new java.util.concurrent.atomic.AtomicLong();
    private final String name="catfood_packets_"+names.incrementAndGet();
    private final Map<Method,Method> forwarding=new HashMap<Method,Method>();
    private final ArrayDeque<Object[]> events=new ArrayDeque<Object[]>();
    private final ArrayList<Object[]> jobs=new ArrayList<Object[]>();
    private volatile Object channel,pipeline,proxy,handler,manager;
    private volatile Object[] capture={0,null,false};
    private volatile Object[][] rules=new Object[0][];
    private volatile boolean stopped,ready;
    private volatile long lease;
    private long generation,sequence,dropped,captured,cancelled;
    private int queuedBytes,serial;
    private long rateStart;private int rateCount;
    private volatile String error;
    private static Class<?> type(ClassLoader loader,String... names)throws Exception {
        for(String name:names)try{return Class.forName(name,false,loader);}catch(ClassNotFoundException ignored){}
        throw new ClassNotFoundException(names[0]);
    }
    private static Method method(Class<?> owner,Class<?>[] args,String... names)throws Exception {
        for(String name:names)try{Method m=owner.getMethod(name,args);m.setAccessible(true);return m;}catch(NoSuchMethodException ignored){}
        throw new NoSuchMethodException(names[0]);
    }
    private static Field field(Class<?> owner,Class<?> expected,String... names)throws Exception {
        for(String name:names)try{Field f=owner.getDeclaredField(name);if(f.getType()!=expected)continue;f.setAccessible(true);return f;}catch(NoSuchFieldException ignored){}
        throw new NoSuchFieldException(names[0]);
    }
    public PacketBridge(Object client)throws Exception {
        this.client=client;ClassLoader loader=client.getClass().getClassLoader();
        Class<?> root=type(loader,"net.minecraft.client.Minecraft","ave");
        Class<?> netHandler=type(loader,"net.minecraft.client.network.NetHandlerPlayClient","net.minecraft.unmapped.C_88014908","bcy");
        Class<?> netManager=type(loader,"net.minecraft.network.NetworkManager","net.minecraft.unmapped.C_05587068","ek");
        Class<?> state=type(loader,"net.minecraft.network.EnumConnectionState","net.minecraft.unmapped.C_98834311","el");
        Class<?> direction=type(loader,"net.minecraft.network.EnumPacketDirection","net.minecraft.unmapped.C_35369014","fg");
        packetType=type(loader,"net.minecraft.network.Packet","net.minecraft.unmapped.C_03562565","ff");
        packetBufferType=type(loader,"net.minecraft.network.PacketBuffer","net.minecraft.unmapped.C_04635774","em");
        channelType=type(loader,"io.netty.channel.Channel");pipelineType=type(loader,"io.netty.channel.ChannelPipeline");
        handlerType=type(loader,"io.netty.channel.ChannelHandler");contextType=type(loader,"io.netty.channel.ChannelHandlerContext");
        promiseType=type(loader,"io.netty.channel.ChannelPromise");futureType=type(loader,"io.netty.util.concurrent.Future");
        bufferType=type(loader,"io.netty.buffer.ByteBuf");referenceType=type(loader,"io.netty.util.ReferenceCounted");
        Class<?> keyType=type(loader,"io.netty.util.AttributeKey");
        protocolKey=field(netManager,keyType,"attrKeyConnectionState","c","f_56494702").get(null);
        channelActive=channelType.getMethod("isActive");protocolAttribute=type(loader,"io.netty.util.AttributeMap").getMethod("attr",keyType);attributeValue=type(loader,"io.netty.util.Attribute").getMethod("get");
        getHandler=method(root,new Class<?>[0],"getNetHandler","u","m_55181026");
        if(getHandler.getReturnType()!=netHandler)throw new NoSuchMethodException("Minecraft connection");
        managerField=field(netHandler,netManager,"netManager","c","f_62887500");
        channelField=field(netManager,channelType,"channel","k","f_32499547");
        play=method(state,new Class<?>[]{int.class},"getById","a","m_29151135").invoke(null,0);
        if(play==null)throw new IllegalStateException("PLAY protocol unavailable");
        Object[] directions=direction.getEnumConstants();if(directions.length!=2)throw new IllegalStateException("Packet directions unavailable");
        serverbound=directions[0];clientbound=directions[1];
        if(!"SERVERBOUND".equals(((Enum<?>)serverbound).name())||!"CLIENTBOUND".equals(((Enum<?>)clientbound).name()))throw new IllegalStateException("Packet directions unavailable");
        packetFactory=method(state,new Class<?>[]{direction,int.class},"getPacket","a","m_04439178");
        packetId=method(state,new Class<?>[]{direction,packetType},"getPacketId","a","m_26121671");
        readPacket=method(packetType,new Class<?>[]{packetBufferType},"readPacketData","a","m_13296744");
        writePacket=method(packetType,new Class<?>[]{packetBufferType},"writePacketData","b","m_17566769");
        bufferConstructor=packetBufferType.getConstructor(bufferType);
        bufferFactory=type(loader,"io.netty.buffer.Unpooled").getMethod("buffer",int.class,int.class);
        listener=Proxy.newProxyInstance(loader,new Class<?>[]{type(loader,"io.netty.util.concurrent.GenericFutureListener")},this);
    }
    private Object buffer(int capacity)throws Exception{return bufferFactory.invoke(null,capacity,65536);}
    private Object call(Class<?> owner,Object object,String name,Class<?>[] types,Object... args)throws Exception{return owner.getMethod(name,types).invoke(object,args);}
    private boolean active(Object value)throws Exception{return value!=null&&(Boolean)channelActive.invoke(value)&&attributeValue.invoke(protocolAttribute.invoke(value,protocolKey))==play;}
    private void release(Object value){if(value!=null&&referenceType.isInstance(value))try{referenceType.getMethod("release").invoke(value);}catch(Exception ignored){}}
    private void dispose(Object packet){
        if(packet==null)return;if(referenceType.isInstance(packet)){release(packet);return;}
        Set<Object> seen=Collections.newSetFromMap(new IdentityHashMap<Object,Boolean>());
        try{for(Class<?> c=packet.getClass();c!=null&&c!=Object.class;c=c.getSuperclass())for(Field f:c.getDeclaredFields())if(!Modifier.isStatic(f.getModifiers())&&bufferType.isAssignableFrom(f.getType())){f.setAccessible(true);Object data=f.get(packet);if(data!=null&&seen.add(data))release(data);}}catch(Exception ignored){}
    }
    private Object currentHandler()throws Exception{return getHandler.invoke(client);}
    private boolean current()throws Exception {
        Object h=currentHandler();return !stopped&&h!=null&&h==handler&&managerField.get(h)==manager&&channelField.get(manager)==channel&&active(channel);
    }
    private void remove(Object oldPipeline,Object oldProxy){if(oldPipeline!=null&&oldProxy!=null)try{call(pipelineType,oldPipeline,"remove",new Class<?>[]{handlerType},oldProxy);}catch(Exception ignored){}}
    public void update()throws Exception {
        if(stopped)return;lease=System.nanoTime()+2000000000L;
        Object h=currentHandler(),m=h==null?null:managerField.get(h),next=m==null?null:channelField.get(m);
        if(!active(next))next=null;
        Object oldPipeline=null,oldProxy=null;
        boolean wanted;
        synchronized(this){wanted=((Integer)capture[0])!=0||rules.length!=0||!jobs.isEmpty();
            if(channel!=next||handler!=h){generation++;dropped+=events.size();events.clear();queuedBytes=0;for(Object[] job:jobs)if((Integer)job[6]<3){job[6]=4;job[7]="connection changed";}}
            if(channel!=next||handler!=h||!wanted){oldPipeline=pipeline;oldProxy=proxy;pipeline=null;proxy=null;ready=false;}
            channel=next;handler=h;manager=m;
        }
        remove(oldPipeline,oldProxy);
        if(next==null||!wanted||proxy!=null)return;
        Object p=call(channelType,next,"pipeline",new Class<?>[0]);String before=null;
        for(Object entry:(List<?>)call(pipelineType,p,"names",new Class<?>[0]))if(call(pipelineType,p,"get",new Class<?>[]{String.class},entry)==m){before=(String)entry;break;}
        if(before==null)throw new IllegalStateException("Minecraft packet handler unavailable");
        ClassLoader loader=channelType.getClassLoader();Object installed=Proxy.newProxyInstance(loader,new Class<?>[]{type(loader,"io.netty.channel.ChannelInboundHandler"),type(loader,"io.netty.channel.ChannelOutboundHandler")},this);
        synchronized(this){if(stopped||channel!=next)return;pipeline=p;proxy=installed;}
        try{call(pipelineType,p,"addBefore",new Class<?>[]{String.class,String.class,handlerType},before,name,installed);}
        catch(Exception failure){synchronized(this){if(proxy==installed){proxy=null;pipeline=null;ready=false;}}throw failure;}
    }
    public void configure(int mask,int[] ids,boolean payload)throws Exception {Object[] next=new Object[]{mask,ids==null?null:ids.clone(),payload};synchronized(this){dropped+=events.size();events.clear();queuedBytes=0;capture=next;}update();}
    public int addRule(int mask,int id,String className)throws Exception {
        int token;synchronized(this){if(rules.length>=32)throw new IllegalStateException("packet filter limit reached");token=++serial;if(token<=0)token=serial=1;
        Object[][] next=Arrays.copyOf(rules,rules.length+1);next[rules.length]=new Object[]{token,mask,id,className};rules=next;}
        try{update();}catch(Exception failure){removeRule(token);throw failure;}return token;
    }
    public boolean removeRule(int id){synchronized(this){for(int i=0;i<rules.length;i++)if((Integer)rules[i][0]==id){Object[][] next=new Object[rules.length-1][];System.arraycopy(rules,0,next,0,i);System.arraycopy(rules,i+1,next,i,rules.length-i-1);rules=next;return true;}}return false;}
    public Object[] status()throws Exception {update();synchronized(this){return new Object[]{channel!=null,ready,generation,events.size(),dropped,captured,cancelled,error};}}
    public Object[] drain(int maximum)throws Exception {update();synchronized(this){int count=Math.min(maximum,events.size());Object[][] result=new Object[count][];for(int i=0;i<count;i++){result[i]=events.removeFirst();queuedBytes-=256+(result[i][3]==null?0:((byte[])result[i][3]).length);}return new Object[]{result,dropped};}}
    private byte[] encode(Object original,Object direction,int id)throws Exception {
        if(id<0)return null;Object packet=packetFactory.invoke(play,direction,id);if(packet==null||packet.getClass()!=original.getClass())return null;
        ArrayList<Object> copies=new ArrayList<Object>();IdentityHashMap<Object,Object> buffers=new IdentityHashMap<Object,Object>();Object output=null;
        try{
            int fields=0,depth=0;
            for(Class<?> c=original.getClass();c!=null&&c!=Object.class;c=c.getSuperclass()){
                if(++depth>8)throw new IllegalArgumentException("packet hierarchy too deep");
                for(Field f:c.getDeclaredFields())if(!Modifier.isStatic(f.getModifiers())){
                    if(++fields>128)throw new IllegalArgumentException("packet field limit");f.setAccessible(true);Object value=f.get(original);
                    if(value!=null&&bufferType.isInstance(value)){
                        Object copy=buffers.get(value);
                        if(copy==null){int size=(Integer)call(bufferType,value,"readableBytes",new Class<?>[0]);if(size>65536)throw new IndexOutOfBoundsException();int index=(Integer)call(bufferType,value,"readerIndex",new Class<?>[0]);Object raw=call(bufferType,value,"copy",new Class<?>[]{int.class,int.class},index,size);copy=packetBufferType.isInstance(value)?bufferConstructor.newInstance(raw):raw;buffers.put(value,copy);copies.add(copy);}
                        Object previous=f.get(packet);if(previous!=null&&previous!=value)release(previous);value=copy;
                    }
                    f.set(packet,value);
                }
            }
            output=buffer(256);Object wrapped=bufferConstructor.newInstance(output);writePacket.invoke(packet,wrapped);
            int count=(Integer)call(bufferType,wrapped,"writerIndex",new Class<?>[0]);byte[] bytes=new byte[count];call(bufferType,wrapped,"getBytes",new Class<?>[]{int.class,byte[].class},0,bytes);return bytes;
        }finally{release(output);for(Object copy:copies)release(copy);}
    }
    private boolean traffic(Object source,boolean sending,Object packet)throws Exception {
        if(stopped||source!=proxy||System.nanoTime()>lease||!packetType.isInstance(packet)||!current())return false;
        int mask=sending?2:1,id=-1;Object direction=sending?serverbound:clientbound;Object number=packetId.invoke(play,direction,packet);if(number instanceof Number)id=((Number)number).intValue();
        String className=packet.getClass().getName();boolean drop=false;
        for(Object[] rule:rules)if((((Integer)rule[1])&mask)!=0&&((Integer)rule[2]<0||(Integer)rule[2]==id)&&(rule[3]==null||rule[3].equals(className))){drop=true;break;}
        Object[] spec=capture;boolean observe=(((Integer)spec[0])&mask)!=0;
        if(observe&&spec[1]!=null){observe=false;for(int selected:(int[])spec[1])if(selected==id){observe=true;break;}}
        byte[] data=null;boolean truncated=false;
        if(observe&&(Boolean)spec[2])try{data=encode(packet,direction,id);truncated=data==null;}catch(Exception unavailable){truncated=true;}
        synchronized(this){if(stopped||source!=proxy||System.nanoTime()>lease)return false;
            if(observe&&capture!=spec){dropped++;observe=false;}
            if(drop)cancelled++;
            if(observe){int bytes=256+(data==null?0:data.length);while(!events.isEmpty()&&(events.size()>=128||queuedBytes+bytes>1048576)){Object[] old=events.removeFirst();queuedBytes-=256+(old[3]==null?0:((byte[])old[3]).length);dropped++;}events.addLast(new Object[]{mask,id,className,data,truncated,drop,++sequence,System.currentTimeMillis()/1000.0,generation});queuedBytes+=bytes;captured++;}
        }
        return drop;
    }
    public int submit(int owner,int id,byte[] data,int timeout)throws Exception {
        update();if(channel==null)throw new IllegalStateException("no active Minecraft connection");Object[] job;
        synchronized(this){if(stopped)throw new IllegalStateException("packet bridge closed");if(jobs.size()>=8)throw new IllegalStateException("packet send limit reached");long now=System.nanoTime();if(now-rateStart>=1000000000L){rateStart=now;rateCount=0;}if(rateCount>=100)throw new IllegalStateException("packet send rate limit reached");rateCount++;
            int token=++serial;if(token<=0)token=serial=1;job=new Object[]{token,owner,id,data.clone(),System.nanoTime()+timeout*1000000L,generation,0,null,null};jobs.add(job);}
        try{update();Object loop=call(channelType,channel,"eventLoop",new Class<?>[0]);((java.util.concurrent.Executor)loop).execute(this);}catch(Exception failure){synchronized(this){jobs.remove(job);}throw failure;}return (Integer)job[0];
    }
    private void cancelFuture(Object[] job){Object future=job[8];if(future!=null)try{futureType.getMethod("cancel",boolean.class).invoke(future,false);}catch(Exception ignored){}}
    public Object[] poll(int id)throws Exception {
        update();Object[] result=null,timed=null;
        synchronized(this){for(Object[] job:jobs)if((Integer)job[0]==id){if((Integer)job[6]<3&&System.nanoTime()>(Long)job[4]){job[6]=4;job[7]="timeout";timed=job;}if((Integer)job[6]>=3){jobs.remove(job);result=new Object[]{true,(Integer)job[6]==3,job[7]};}else result=new Object[]{false,false,null};break;}}
        if(timed!=null)cancelFuture(timed);update();return result==null?new Object[]{true,false,"send cancelled"}:result;
    }
    public void cancel(int owner){ArrayList<Object[]> removed=new ArrayList<Object[]>();synchronized(this){for(Iterator<Object[]> it=jobs.iterator();it.hasNext();){Object[] job=it.next();if((Integer)job[1]==owner){job[6]=4;job[7]="send cancelled";removed.add(job);it.remove();}}}for(Object[] job:removed)cancelFuture(job);try{update();}catch(Exception ignored){}}
    public void run(){
        for(;;){Object[] job=null;Object target;
            synchronized(this){for(Object[] entry:jobs)if((Integer)entry[6]==0){job=entry;job[6]=1;break;}target=channel;}if(job==null)return;
            Object packet=null,input=null;
            try{
                if(!current()||target!=channel||(Long)job[5]!=generation||System.nanoTime()>(Long)job[4])throw new IllegalStateException("connection changed");
                if(!ready)throw new IllegalStateException("packet hook not ready");
                packet=packetFactory.invoke(play,serverbound,job[2]);if(packet==null)throw new IllegalArgumentException("unknown serverbound packet ID");
                input=buffer(Math.max(1,((byte[])job[3]).length));call(bufferType,input,"writeBytes",new Class<?>[]{byte[].class},job[3]);Object wrappedInput=bufferConstructor.newInstance(input);readPacket.invoke(packet,wrappedInput);
                if((Integer)call(bufferType,wrappedInput,"readableBytes",new Class<?>[0])!=0)throw new IllegalArgumentException("packet payload has trailing bytes");
                synchronized(this){if(stopped||(Integer)job[6]!=1||target!=channel||(Long)job[5]!=generation){dispose(packet);packet=null;continue;}job[6]=2;job[3]=null;}
                Object future=call(channelType,target,"writeAndFlush",new Class<?>[]{Object.class},packet);packet=null;
                boolean abandoned;synchronized(this){job[8]=future;abandoned=stopped||(Integer)job[6]>=3;}
                if(abandoned)cancelFuture(job);
                Class<?> listenerType=listener.getClass().getInterfaces()[0];futureType.getMethod("addListener",listenerType).invoke(future,listener);
            }catch(Exception failure){synchronized(this){if((Integer)job[6]<3){job[6]=4;Throwable cause=failure instanceof InvocationTargetException?((InvocationTargetException)failure).getCause():failure;String message=cause.getMessage();job[7]="connection changed".equals(message)||"packet hook not ready".equals(message)||"unknown serverbound packet ID".equals(message)||"packet payload has trailing bytes".equals(message)?message:"invalid packet payload or failed write";}}dispose(packet);}
            finally{release(input);}
        }
    }
    public void close(){Object p,x;ArrayList<Object[]> removed;synchronized(this){stopped=true;ready=false;capture=new Object[]{0,null,false};rules=new Object[0][];events.clear();queuedBytes=0;p=pipeline;x=proxy;pipeline=null;proxy=null;channel=null;handler=null;manager=null;removed=new ArrayList<Object[]>(jobs);jobs.clear();for(Object[] job:removed){job[6]=4;job[7]="send cancelled";}}for(Object[] job:removed)cancelFuture(job);remove(p,x);}
    public Object invoke(Object source,Method method,Object[] args)throws Throwable {
        String action=method.getName();
        if(method.getDeclaringClass()==Object.class){if(action.equals("toString"))return name;if(action.equals("hashCode"))return System.identityHashCode(source);if(action.equals("equals"))return source==args[0];}
        if(action.equals("operationComplete")){
            Object future=args[0];boolean success=(Boolean)futureType.getMethod("isSuccess").invoke(future);Throwable cause=(Throwable)futureType.getMethod("cause").invoke(future);
            synchronized(this){for(Object[] job:jobs)if(job[8]==future&&(Integer)job[6]<3){job[6]=success?3:4;job[7]=success?null:cause instanceof CancellationException?"packet cancelled by filter":"packet write failed";job[3]=null;break;}}return null;
        }
        if(action.equals("handlerAdded")){if(stopped||source!=proxy)remove(call(contextType,args[0],"pipeline",new Class<?>[0]),source);else ready=true;return null;}
        if(action.equals("handlerRemoved")){synchronized(this){if(source==proxy){proxy=null;pipeline=null;ready=false;}}return null;}
        boolean traffic=action.equals("write")||action.equals("channelRead"),drop=false;
        if(traffic)try{drop=traffic(source,action.equals("write"),args[1]);}catch(Exception unavailable){error="packet inspection unavailable";rules=new Object[0][];}
        if(drop){dispose(args[1]);if(action.equals("write"))promiseType.getMethod("tryFailure",Throwable.class).invoke(args[2],new CancellationException("Catfood packet filter"));return null;}
        String target=action.startsWith("channel")?"fire"+Character.toUpperCase(action.charAt(0))+action.substring(1):action.equals("userEventTriggered")?"fireUserEventTriggered":action.equals("exceptionCaught")?"fireExceptionCaught":action;
        Method next;synchronized(forwarding){next=forwarding.get(method);if(next==null){next=contextType.getMethod(target,Arrays.copyOfRange(method.getParameterTypes(),1,method.getParameterTypes().length));forwarding.put(method,next);}}
        try{next.invoke(args[0],Arrays.copyOfRange(args,1,args.length));}catch(InvocationTargetException failure){throw failure.getCause();}return null;
    }
}
