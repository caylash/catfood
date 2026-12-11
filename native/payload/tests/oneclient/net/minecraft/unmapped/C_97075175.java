package net.minecraft.unmapped;
public class C_97075175 {
    protected byte fixtureId;
    public C_97075175(int id){fixtureId=(byte)id;}
    public byte m_65815168(){return fixtureId;}
    public static class Numeric extends C_97075175 {
        private final long integer;private final double floating;
        public Numeric(int id,long integer,double floating){super(id);this.integer=integer;this.floating=floating;}
        public long m_39484295(){return integer;}
        public double m_75677215(){return floating;}
    }
    public static class Text extends C_97075175 {
        private final String text;
        public Text(String text){super(8);this.text=text;}
        public String m_69482637(){return text;}
    }
    public static class Bytes extends C_97075175 {
        private final byte[] values;
        public Bytes(byte[] values){super(7);this.values=values;}
        public byte[] m_28487305(){return values;}
    }
    public static class Ints extends C_97075175 {
        private final int[] values;
        public Ints(int[] values){super(11);this.values=values;}
        public int[] m_03787618(){return values;}
    }
}
