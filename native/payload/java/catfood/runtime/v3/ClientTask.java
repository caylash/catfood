package catfood.runtime.v3;

import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

/** Runs one requested action after Minecraft schedules it on its client thread. */
public final class ClientTask implements Runnable {
    private final Object client;
    private final Field playerField;
    private final Object expectedPlayer;
    private final Object target;
    private final Method action;
    private final Field targetField;
    private final Object value;

    public ClientTask(Object client, Field playerField, Object player, Object target,
                      Method action, Field targetField, Object value) {
        this.client = client;
        this.playerField = playerField;
        this.expectedPlayer = player;
        this.target = target;
        this.action = action;
        this.targetField = targetField;
        this.value = value;
        playerField.setAccessible(true);
        if (action != null) action.setAccessible(true);
        if (targetField != null) targetField.setAccessible(true);
    }

    public void run() {
        try {
            if (playerField.get(client) != expectedPlayer) throw new IllegalStateException("Minecraft player changed before the task ran");
            if (targetField != null) targetField.set(target, value);
            else action.invoke(target, value);
        } catch (InvocationTargetException e) {
            throw new RuntimeException("Minecraft rejected the action", e.getCause());
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException("Minecraft task reflection failed", e);
        }
    }
}
