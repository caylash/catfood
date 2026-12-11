package catfood.fixture;
import net.minecraft.unmapped.C_03562565;
import net.minecraft.unmapped.C_04635774;
import net.minecraft.unmapped.C_05587068;
import net.minecraft.unmapped.C_88014908;
import net.minecraft.unmapped.C_98834311;
import io.netty.bootstrap.Bootstrap;
import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.*;
import io.netty.channel.local.*;
import io.netty.buffer.*;
import java.util.concurrent.atomic.AtomicInteger;

public class PacketFixture {
    public static final class Data implements C_03562565 {
        public int value;
        public Data(){}public Data(int value){this.value=value;}
        public void m_13296744(C_04635774 data){value=data.readInt();}
        public void m_17566769(C_04635774 data){data.writeInt(value);}
    }
    public static final class Buffer implements C_03562565 {
        public C_04635774 data;
        public Buffer(){}
        public Buffer(int value){data=new C_04635774(Unpooled.buffer(8));data.writeInt(123);data.writeInt(value);data.readInt();}
        public void m_13296744(C_04635774 input){data=new C_04635774(input.readBytes(input.readableBytes()));}
        public void m_17566769(C_04635774 output){output.writeBytes(data);}
    }
    public static final class Large implements C_03562565 {
        public void m_13296744(C_04635774 input){}
        public void m_17566769(C_04635774 output){output.writeBytes(new byte[65537]);}
    }
    public static final class Broken implements C_03562565 {
        public void m_13296744(C_04635774 input){throw new IllegalArgumentException("fixture decoding failed");}
        public void m_17566769(C_04635774 output){throw new IllegalStateException("fixture serialization failed");}
    }
    private static final EventLoopGroup group=new LocalEventLoopGroup(2);
    private static final AtomicInteger sent=new AtomicInteger(),read=new AtomicInteger(),last=new AtomicInteger(),bufferRead=new AtomicInteger(),releases=new AtomicInteger();
    private static volatile C_88014908 handler;
    private static Channel listener,peer;
    private static boolean initialized;
    private static volatile Object client;
    private static final java.util.ArrayList<Object[]> held=new java.util.ArrayList<Object[]>();
    private static synchronized void connect()throws Exception {
        if(listener==null){listener=new ServerBootstrap().group(group).channel(LocalServerChannel.class).childHandler(new ChannelInitializer<LocalChannel>(){protected void initChannel(LocalChannel channel){peer=channel;channel.pipeline().addLast(new ChannelInboundHandlerAdapter(){public void channelRead(ChannelHandlerContext context,Object packet){sent.incrementAndGet();if(packet instanceof Data){last.set(((Data)packet).value);context.writeAndFlush(new Data(((Data)packet).value+1));}else if(packet instanceof Buffer){Buffer p=(Buffer)packet;last.set(p.data.readInt());bufferRead.set(p.data.readerIndex());p.data.release();releases.incrementAndGet();context.writeAndFlush(new Data(last.get()+1));}}});}}).bind(new LocalAddress("catfood-packet-fixture")).sync().channel();}
        final C_05587068 manager=new C_05587068();Channel channel=new Bootstrap().group(group).channel(LocalChannel.class).handler(new ChannelInitializer<LocalChannel>(){protected void initChannel(LocalChannel channel){channel.pipeline().addLast("packet_handler",manager);}}).connect(listener.localAddress()).sync().channel();channel.attr(C_05587068.f_56494702).set(C_98834311.PLAY);manager.f_32499547=channel;handler=new C_88014908(manager);
    }
    public static synchronized C_88014908 handler()throws Exception {if(!initialized){initialized=true;if(!Boolean.getBoolean("catfood.fixture.menu"))connect();}return handler;}
    public static C_88014908 handler(Object game)throws Exception {client=game;return handler();}
    public static void received(Object packet){read.incrementAndGet();if(packet instanceof Buffer){Buffer p=(Buffer)packet;bufferRead.set(p.data.readerIndex());last.set(p.data.readInt());p.data.release();releases.incrementAndGet();}}
    public static String command(String command)throws Exception {
        handler();
        if(command.equals("disconnect")){C_88014908 old=handler;handler=null;if(old!=null)old.f_62887500.f_32499547.close().sync();return "disconnected";}
        if(command.equals("reconnect")){command("disconnect");connect();return "connected";}
        if(command.equals("protocol-off")){handler.f_62887500.f_32499547.attr(C_05587068.f_56494702).set(null);return "protocol off";}
        if(command.equals("protocol-on")){handler.f_62887500.f_32499547.attr(C_05587068.f_56494702).set(C_98834311.PLAY);return "protocol on";}
        if(command.equals("hold")){final Channel channel=handler.f_62887500.f_32499547;channel.pipeline().addFirst("fixture_hold",new ChannelOutboundHandlerAdapter(){public void write(ChannelHandlerContext context,Object packet,ChannelPromise promise){held.add(new Object[]{context,packet,promise});}});channel.eventLoop().submit(new Runnable(){public void run(){}}).sync();return "holding";}
        if(command.equals("release")){final Channel channel=handler.f_62887500.f_32499547;channel.eventLoop().submit(new Runnable(){public void run(){for(Object[] item:held)((ChannelHandlerContext)item[0]).write(item[1],(ChannelPromise)item[2]);held.clear();channel.pipeline().remove("fixture_hold");channel.flush();}}).sync();return "released";}
        if(command.equals("lease-test")){
            Class<?> type=Class.forName("catfood.runtime.v44.PacketBridge");Object bridge=type.getConstructor(Object.class).newInstance(client);
            try{type.getMethod("addRule",int.class,int.class,String.class).invoke(bridge,2,1,null);for(int i=0;i<100;i++){Object[] status=(Object[])type.getMethod("status").invoke(bridge);if(Boolean.TRUE.equals(status[1]))break;Thread.sleep(5);}
                Channel channel=handler.f_62887500.f_32499547;ChannelFuture rejected=channel.writeAndFlush(new Data(10));rejected.await(1000);if(rejected.isSuccess()||!(rejected.cause() instanceof java.util.concurrent.CancellationException))throw new AssertionError("active filter did not cancel");
                Thread.sleep(2100);ChannelFuture accepted=channel.writeAndFlush(new Data(11));accepted.sync();return "lease passed";
            }finally{type.getMethod("close").invoke(bridge);}
        }
        if(command.startsWith("inject:")){int value=Integer.parseInt(command.substring(7));peer.writeAndFlush(new Data(value)).sync();return "injected";}
        if(command.equals("buffer")){Buffer packet=new Buffer(99);peer.writeAndFlush(packet).sync();return "buffer";}
        if(command.equals("large")){peer.writeAndFlush(new Large()).sync();return "large";}
        if(command.equals("broken")){peer.writeAndFlush(new Broken()).sync();return "broken";}
        if(command.startsWith("burst:")){int count=Integer.parseInt(command.substring(6));for(int i=0;i<count;i++)peer.write(new Data(i));peer.flush();return "burst";}
        if(command.startsWith("payload-burst:")){int count=Integer.parseInt(command.substring(14));for(int i=0;i<count;i++){Buffer packet=new Buffer();packet.data=new C_04635774(Unpooled.buffer(32768));packet.data.writeZero(32768);peer.write(packet);}peer.flush();return "payload burst";}
        if(command.equals("stats")){int hooks=0;C_88014908 current=handler;if(current!=null)for(String name:current.f_62887500.f_32499547.pipeline().names())if(name.startsWith("catfood_packets_"))hooks++;return sent.get()+" "+read.get()+" "+last.get()+" "+bufferRead.get()+" "+releases.get()+" "+hooks;}
        throw new IllegalArgumentException("unknown fixture command");
    }
}
