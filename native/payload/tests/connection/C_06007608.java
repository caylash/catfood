package net.minecraft.unmapped;
public class C_06007608 {
    public enum C_36868821 {
        NOT_SET(-1,""),SURVIVAL(0,"survival"),CREATIVE(1,"creative"),ADVENTURE(2,"adventure"),SPECTATOR(3,"spectator");
        private final int id;private final String name;
        C_36868821(int id,String name){this.id=id;this.name=name;}
        public int m_96727339(){return id;}
        public String m_51006294(){return name;}
    }
}
