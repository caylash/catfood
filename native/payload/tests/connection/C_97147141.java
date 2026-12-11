package net.minecraft.unmapped;
import com.mojang.authlib.GameProfile;
public class C_97147141 {
    public GameProfile account;public int ping;public C_06007608.C_36868821 mode;
    public C_95231345 label;
    public C_97147141(int id,String name,int ping,C_06007608.C_36868821 mode){this.account=new GameProfile(new java.util.UUID(0,id),name);this.ping=ping;this.mode=mode;}
    public GameProfile m_15269411(){ConnectionFixture.client();ConnectionFixture.change();return account;}
    public int m_77971615(){ConnectionFixture.client();return ping;}
    public C_06007608.C_36868821 m_10134581(){ConnectionFixture.client();return mode;}
    public C_95231345 m_93267006(){ConnectionFixture.client();return label;}
}
