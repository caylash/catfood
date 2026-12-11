package com.catfood.forge;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.minecraft.client.Minecraft;
import net.minecraft.client.entity.EntityPlayerSP;
import net.minecraft.client.multiplayer.WorldClient;
import net.minecraft.command.CommandBase;
import net.minecraft.command.CommandException;
import net.minecraft.command.ICommandSender;
import net.minecraft.item.ItemStack;
import net.minecraft.util.BlockPos;
import net.minecraft.util.ChatComponentText;
import net.minecraftforge.client.ClientCommandHandler;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.common.event.FMLInitializationEvent;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/** Explicit, read-only snapshot export for a user's local single-player world. */
@Mod(modid = "catfoodsnapshot", name = "Catfood Snapshot", version = "1.0.0",
        acceptedMinecraftVersions = "[1.8.9]", clientSideOnly = true)
public final class CatfoodSnapshotMod {
    private static final Gson JSON = new GsonBuilder().setPrettyPrinting().create();

    @Mod.EventHandler
    public void initialize(FMLInitializationEvent event) {
        ClientCommandHandler.instance.registerCommand(new SnapshotCommand());
    }

    private static JsonObject capture(Minecraft client) {
        EntityPlayerSP player = client.thePlayer;
        WorldClient world = client.theWorld;
        JsonObject result = new JsonObject();
        result.addProperty("schema", 1);
        result.addProperty("source", "catfood-forge-1.8.9");
        result.addProperty("captured_at", System.currentTimeMillis());

        JsonObject position = new JsonObject();
        position.addProperty("x", player.posX);
        position.addProperty("y", player.posY);
        position.addProperty("z", player.posZ);
        JsonObject rotation = new JsonObject();
        rotation.addProperty("yaw", player.rotationYaw);
        rotation.addProperty("pitch", player.rotationPitch);
        JsonObject experience = new JsonObject();
        experience.addProperty("level", player.experienceLevel);
        experience.addProperty("total", player.experienceTotal);
        experience.addProperty("progress", player.experience);

        JsonObject playerData = new JsonObject();
        playerData.addProperty("name", player.getName());
        playerData.add("position", position);
        playerData.add("rotation", rotation);
        playerData.add("experience", experience);
        playerData.addProperty("health", player.getHealth());
        playerData.addProperty("max_health", player.getMaxHealth());
        playerData.addProperty("food_level", player.getFoodStats().getFoodLevel());
        playerData.addProperty("saturation", player.getFoodStats().getSaturationLevel());
        playerData.addProperty("armor", player.getTotalArmorValue());
        playerData.addProperty("dimension", player.dimension);
        playerData.addProperty("selected_slot", player.inventory.currentItem);
        playerData.addProperty("eye_height", player.getEyeHeight());
        playerData.addProperty("on_ground", player.onGround);
        playerData.addProperty("creative", player.capabilities.isCreativeMode);
        playerData.addProperty("spectator", player.isSpectator());
        playerData.addProperty("alive", player.isEntityAlive());
        result.add("player", playerData);

        JsonObject worldData = new JsonObject();
        worldData.addProperty("time", world.getWorldTime());
        worldData.addProperty("total_time", world.getTotalWorldTime());
        worldData.addProperty("raining", world.isRaining());
        worldData.addProperty("thundering", world.isThundering());
        worldData.addProperty("daytime", world.isDaytime());
        worldData.addProperty("difficulty", world.getDifficulty().name());
        worldData.addProperty("biome", world.getBiomeGenForCoords(new BlockPos(player.posX, player.posY, player.posZ)).biomeName);
        result.add("world", worldData);

        JsonArray inventory = new JsonArray();
        ItemStack[] slots = player.inventory.mainInventory;
        for (int slot = 0; slot < slots.length; slot++) {
            ItemStack stack = slots[slot];
            if (stack == null || stack.stackSize <= 0) continue;
            JsonObject entry = new JsonObject();
            entry.addProperty("slot", slot);
            entry.addProperty("name", stack.getDisplayName());
            entry.addProperty("count", stack.stackSize);
            entry.addProperty("damage", stack.getItemDamage());
            inventory.add(entry);
        }
        result.add("inventory", inventory);

        JsonObject clientData = new JsonObject();
        clientData.addProperty("fps", Minecraft.getDebugFPS());
        result.add("client", clientData);
        return result;
    }

    private static Path writeSnapshot(Minecraft client) throws IOException {
        Path directory = client.mcDataDir.toPath().resolve("config").resolve("catfood");
        Files.createDirectories(directory);
        Path destination = directory.resolve("snapshot.json");
        Path temporary = Files.createTempFile(directory, "snapshot-", ".tmp");
        try {
            Files.write(temporary, JSON.toJson(capture(client)).getBytes(StandardCharsets.UTF_8));
            try {
                Files.move(temporary, destination, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException unsupported) {
                Files.move(temporary, destination, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(temporary);
        }
        return destination;
    }

    private static final class SnapshotCommand extends CommandBase {
        @Override public String getCommandName() { return "catfoodsnapshot"; }
        @Override public String getCommandUsage(ICommandSender sender) { return "/catfoodsnapshot"; }
        @Override public int getRequiredPermissionLevel() { return 0; }

        @Override
        public void processCommand(ICommandSender sender, String[] args) throws CommandException {
            Minecraft client = Minecraft.getMinecraft();
            if (args.length != 0 || !client.isSingleplayer() || client.thePlayer == null || client.theWorld == null) {
                sender.addChatMessage(new ChatComponentText("Catfood snapshot: use /catfoodsnapshot in your own single-player world."));
                return;
            }
            try {
                Path output = writeSnapshot(client);
                sender.addChatMessage(new ChatComponentText("Catfood snapshot saved: " + output.toAbsolutePath()));
            } catch (IOException | RuntimeException failure) {
                sender.addChatMessage(new ChatComponentText("Catfood snapshot could not be saved: " + failure.getMessage()));
            }
        }
    }
}
