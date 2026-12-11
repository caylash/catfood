package net.minecraft.unmapped;
public class C_05587068 extends io.netty.channel.ChannelInboundHandlerAdapter {
    public static final io.netty.util.AttributeKey<C_98834311> f_56494702=io.netty.util.AttributeKey.valueOf("protocol");
    public io.netty.channel.Channel f_32499547;
    @Override public void channelRead(io.netty.channel.ChannelHandlerContext context,Object packet){catfood.fixture.PacketFixture.received(packet);}
}
