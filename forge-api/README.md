# Catfood Snapshot for Forge 1.8.9

A client-only Forge mod for a user's own single-player world. It exports a read-only snapshot when the user types `/catfoodsnapshot`. It does not attach to another process, run scripts in the game, communicate over the network, or modify game state.

## Build

The project uses the official [Forge 1.8.9 MDK](https://files.minecraftforge.net/net/minecraftforge/forge/index_1.8.9.html), Forge 11.15.1.2318 and its legacy Gradle wrapper. Use a JDK 8 environment:

```powershell
.\gradlew.bat setupDecompWorkspace build
```

On this workspace `build.cmd` uses the local JDK 8 toolchain automatically if present and keeps the Gradle cache inside the project.

The reobfuscated mod JAR is expected at `build/libs/catfood-snapshot-1.0.0.jar`. Install it into a normal Forge 1.8.9 client's `mods` folder only when you want to use the exporter.

## Capture and inspect

1. Open your own single-player world and type `/catfoodsnapshot` in chat. The mod writes `config/catfood/snapshot.json` under that Minecraft instance's game directory. Subsequent explicit captures replace that file.
2. In Catfood, select **Problems → Load snapshot**, and choose the exported JSON file.
3. Open a Lua file and click **Debug**. The local-only `snapshot` module exposes copies of the captured player, world, inventory and FPS data.

No data changes after capture; there is no background collection or live connection. The snapshot contains local player name, coordinates, status and inventory, not server addresses, account tokens or other players' information. Keep the file private if you do not want to share those values.
