package catfood.runtime.v54;
import java.lang.ref.WeakReference;
import java.lang.reflect.*;
import java.util.concurrent.atomic.AtomicLong;

/** One reload observer per resource manager; never retains a client, world or script. */
public final class FontResources implements InvocationHandler {
    private static final AtomicLong generation=new AtomicLong();
    private static WeakReference<Object> manager=new WeakReference<Object>(null);
    private static Exception failure;
    public static long epoch(){return generation.get();}
    public static synchronized long ensure(Object client)throws Exception {
        ClassLoader loader=client.getClass().getClassLoader();Class<?> game=GuiCapture.type(loader,"net.minecraft.client.Minecraft","ave");
        Object resources=GuiCapture.method(game,"getResourceManager","Q","m_11332062").invoke(client);
        if(resources==null)throw new IllegalStateException("Minecraft resources unavailable");
        if(manager.get()==resources){if(failure!=null)throw new IllegalStateException("Font reload observer unavailable",failure);return epoch();}
        Class<?> owner=GuiCapture.type(loader,"net.minecraft.client.resources.IReloadableResourceManager","bng","net.minecraft.unmapped.C_67935091"),listener=GuiCapture.type(loader,"net.minecraft.client.resources.IResourceManagerReloadListener","bnj","net.minecraft.unmapped.C_65593626");
        Method register=GuiCapture.method(owner,"registerReloadListener","a","m_53526000",listener);Object proxy=Proxy.newProxyInstance(loader,new Class<?>[]{listener},new FontResources());
        manager=new WeakReference<Object>(resources);failure=null;
        try{register.invoke(resources,proxy);generation.incrementAndGet();}catch(Exception error){failure=error;throw error;}return epoch();
    }
    public Object invoke(Object proxy,Method method,Object[] args){
        if(method.getDeclaringClass()==Object.class){if(method.getName().equals("equals"))return proxy==args[0];if(method.getName().equals("hashCode"))return System.identityHashCode(proxy);return "Catfood font resource observer";}
        if(method.getReturnType()!=void.class||args==null||args.length!=1)throw new IllegalStateException("Unsupported resource callback");generation.incrementAndGet();return null;
    }
}
