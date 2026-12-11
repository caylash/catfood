package net.minecraft.unmapped;
public enum C_98834311 {
    PLAY;
    public static C_98834311 m_29151135(int id){return id==0?PLAY:null;}
    public C_03562565 m_04439178(C_35369014 direction,int id){return id==1?new catfood.fixture.PacketFixture.Data():id==2?new catfood.fixture.PacketFixture.Buffer():id==3?new catfood.fixture.PacketFixture.Large():id==4?new catfood.fixture.PacketFixture.Broken():null;}
    public Integer m_26121671(C_35369014 direction,C_03562565 packet){Class<?> type=packet.getClass();return type==catfood.fixture.PacketFixture.Data.class?1:type==catfood.fixture.PacketFixture.Buffer.class?2:type==catfood.fixture.PacketFixture.Large.class?3:type==catfood.fixture.PacketFixture.Broken.class?4:null;}
}
