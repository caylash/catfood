package net.minecraft.unmapped;
public class C_70106630 implements C_53396390 {
    public final C_22168528 resource;
    public final float volume,pitch;
    private C_70106630(C_22168528 resource,float volume,float pitch,boolean repeat,int delay,C_53396390.C_94767121 attenuation,float x,float y,float z){
        if(repeat||delay!=0||attenuation!=C_53396390.C_94767121.f_76649173||x!=0||y!=0||z!=0)throw new IllegalArgumentException("Unexpected positional/repeating sound");
        this.resource=resource;this.volume=volume;this.pitch=pitch;
    }
}
