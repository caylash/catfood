package net.minecraft.unmapped;
public class C_22168528 {
    private final String value;
    public C_22168528(String value){this.value=value.indexOf(':')<0?"minecraft:"+value:value;}
    public String toString(){return value;}
    public int hashCode(){return value.hashCode();}
    public boolean equals(Object other){return other instanceof C_22168528&&value.equals(other.toString());}
}
