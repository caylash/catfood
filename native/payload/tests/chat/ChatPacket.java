package catfood.fixture;
import net.minecraft.unmapped.C_03562565;
import net.minecraft.unmapped.C_04635774;
public class ChatPacket implements C_03562565 {
    public byte[] payload=new byte[0];
    public ChatPacket(){}
    public ChatPacket(byte[] data){payload=data;}
    public ChatPacket(String json,int position){
        byte[] bytes=json.getBytes(java.nio.charset.StandardCharsets.UTF_8);java.io.ByteArrayOutputStream output=new java.io.ByteArrayOutputStream();int size=bytes.length;
        do{int next=size&127;size>>>=7;output.write(size==0?next:next|128);}while(size!=0);
        output.write(bytes,0,bytes.length);output.write(position);payload=output.toByteArray();
    }
    public void m_13296744(C_04635774 input){payload=new byte[input.readableBytes()];input.readBytes(payload);}
    public void m_17566769(C_04635774 output){output.writeBytes(payload);}
}
