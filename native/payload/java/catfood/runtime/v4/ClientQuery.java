package catfood.runtime.v4;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.InvocationTargetException;
import java.util.concurrent.Callable;

/** Reads game state on the client thread after checking the captured context. */
public final class ClientQuery implements Callable<Object> {
    private final Object client, expectedPlayer, expectedWorld, target;
    private final Field playerField, worldField;
    private final Method condition, action;
    private final Object[] arguments;

    public ClientQuery(Object client, Field playerField, Object player, Field worldField,
                       Object world, Object target, Method condition, Method action, Object[] arguments) {
        this.client = client;
        this.playerField = playerField;
        this.expectedPlayer = player;
        this.worldField = worldField;
        this.expectedWorld = world;
        this.target = target;
        this.condition = condition;
        this.action = action;
        this.arguments = arguments;
        playerField.setAccessible(true);
        worldField.setAccessible(true);
        if (condition != null) condition.setAccessible(true);
        action.setAccessible(true);
    }

    public Object call() throws Exception {
        if (playerField.get(client) != expectedPlayer) throw new IllegalStateException("Minecraft player changed before the query ran");
        if (worldField.get(expectedPlayer) != expectedWorld) throw new IllegalStateException("Minecraft world changed before the query ran");
        try {
            if (condition != null && !Boolean.TRUE.equals(condition.invoke(target, arguments[0], Boolean.FALSE))) return null;
            return action.invoke(target, arguments);
        } catch (InvocationTargetException error) {
            Throwable cause = error.getCause();
            if (cause instanceof Exception) throw (Exception) cause;
            if (cause instanceof Error) throw (Error) cause;
            throw new RuntimeException(cause);
        }
    }
}
