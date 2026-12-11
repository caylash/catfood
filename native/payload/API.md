# Catfood game API

These functions run in the connected Minecraft 1.8.9 JVM. The current bindings include Lunar/vanilla, named, and OneClient aliases.

| Function | Result |
| --- | --- |
| `mc.raycast(from, to, options?)` | Terrain collision ray between supplied world positions; returns hit,status. See [general raycasting](#general-raycasting). API 76. |
| `mc.settings()` | Copied display settings, available at menus. See [settings and localization](#settings-and-localization). API 75. |
| `mc.translate(key, ...)` | Localized game/resource-pack/mod text, or nil for an unknown key. API 75. |
| `minecraft.strip_formatting(text)` | Removes recognized legacy color/style codes from supplied text. Pure data helper, API 75. |
| `mc.in_world()` | Whether a local player is available. |
| `mc.game_focused()` | Minecraft's gameplay input-focus flag, also available without a player. This is separate from the operating system foreground-window state. Requires API 18. |
| `mc.window_focused()` | Whether this Minecraft process's visible LWJGL/GLFW game window is the Windows foreground window. Available at menus. This detects Alt-Tab even when Minecraft retains its gameplay-focus flag. Requires API 27. |
| `mc.window()` | Copied Minecraft display-pixel `width` and `height`, `fullscreen`, and Windows `focused` state. Available at menus; dimensions may be zero during startup. Requires API 28. |
| `mc.client()` | Groups `fps`, `paused`, `singleplayer`, `game_focused`, `screen_open`, and `window`. API 44 copies the Java fields in one client task; the OS focused flag is sampled after the task. Available without a player; stalled client tasks raise errors. Introduced in API 28. |
| `mc.swing_hand()` | Runs the normal Minecraft hand-swing action on the client thread, including its normal animation synchronization. Requires a player/world. It does not attack or break a block. Requires API 29. |
| `mc.set_sprinting(enabled)` | Sets player sprint state on the client thread. Requires a boolean and player/world. Normal movement input can change the state again; this is a one-time request. Requires API 29. |
| `mc.set_rotation(yaw, pitch)` | Sets the local view through normal Entity rotation on the client thread. Finite yaw wraps to [-180,180); pitch must be from -90 (up) to 90 (down). Updates previous angles to avoid interpolation from the old view. Requires stable player/world; allowed while a GUI is open. Returns nil. Normal input and server corrections can change the view again. Requires API 45. |
| `mc.click_slot(window_id, slot, button?, action?)` | Normal container click: button 0 left (default), 1 right; action defaults to `"pickup"`. API 55 adds `"drop"` (0 one item, 1 whole stack, with an empty cursor) and `"collect"` (normal double-click collection onto a held cursor stack; 0 forward, 1 reverse). Window ID 0 to 127, slot number 0 to 32767. Rejects a mismatched window, changed container or unavailable slot. Returns nil after dispatch; Minecraft decides whether the action changes items. Introduced in API 30. |
| `mc.click_gui(x, y, button?)` | Dispatches the active screen's normal mouse press/release handlers on the client thread. Uses scaled GUI coordinates from mc.screen; integer x/y must be 0 to 32768, button 0 to 15 (default 0/left). Returns false without a screen or outside its dimensions; true reports handler dispatch, independent of whether a button handled it. Available at menus; rejects a replaced/resized screen before acting. Requires API 53. |
| `mc.type_gui(text, key?)` | Dispatches text and an optional trailing uppercase LWJGL key name through the captured GUI's keyTyped handler. Returns the number of dispatched UTF-16 text units plus key events, or 0 without a screen. Text must be valid UTF-8, at most 256 UTF-16 units, with no ASCII controls. Empty text allows key-only input, such as `mc.type_gui("", "ESCAPE")`. Available at menus. Requires API 54. |
| `mc.quick_move(window_id, slot)` | Shift-clicks a slot using Minecraft's normal container logic, with the same context and window checks. Requires API 30. |
| `mc.swap_hotbar(window_id, slot, hotbar)` | Requests a container-slot swap with hotbar index 0 to 8, using the normal controller and the same context checks. Requires API 30. |
| `mc.close_container(window_id)` | Closes the matching active inventory/container GUI through Minecraft's normal close action on the client thread. Rejects changed player/world, container or screen, wrong window ID, and a nonempty cursor stack. Window ID must be 0 to 127. Returns `nil` after the call completes. Requires API 32. |
| `mc.use_item()` | Uses the current held stack through Minecraft's normal controller on the client thread. Returns false for an empty hand; otherwise returns the controller's stack-change result, which is not a server acknowledgement or a guarantee that an animation started. Rejects changed player/world/inventory/selected slot/stack and open GUI screens. Requires API 33. |
| `mc.interact_block()` | Right-clicks the current crosshair block through the normal controller, including normal mod hooks. Checks the captured held item and crosshair target, loaded terrain and the controller's current reach. Returns false with no block hit, unloaded terrain or an out-of-reach hit; otherwise the controller result. Requires API 33. |
| `mc.screen(include_buttons?)` | Copies the active GUI's `class_name` and optional `window_id` on the client thread. API 51 adds scaled GUI `width,height`, distinct from mc.window display pixels; zero is valid during initialization. API 52 optional boolean true adds copied standard GUI buttons; default false skips them. Returns nil with no GUI. Available at menus. Class names depend on launcher/mods; use window_id to identify container screens. Requires API 33. |
| `mc.project(objects, kind?)` | Projects a dense array of up to 128 world-space `{x,y,z}` records using one client-thread snapshot of the most recent render camera. Returns `{width,height,points}` with matching input order. Each point has `visible`; visible points add display-pixel `x,y` and normalized `depth` from 0 to 1. Returns nil without a player/world or ready camera. Point mode is API 36; API 38 adds kind `"box"`, described below. |
| `mc.blocks(positions, include_properties?)` | Copies a dense array of up to 128 `{x,y,z}` positions in one client task. Results keep input order and duplicates: each entry is the usual mc.block record, or false for unloaded terrain. Air is a regular record. Optional boolean true adds stored properties using the same copier as mc.block. Uses its coordinate bounds. Returns nil without a player/world; empty input returns an empty array in a world. Requires API 56. |
| `mc.draw(commands)` | Replaces the script's custom drawing frame with up to 128 line, box or text commands in raw display pixels. Returns command count. Requires managed Execute and API 33. |
| `mc.clear_draw()` | Destroys the script's custom drawing overlay; independent of mob ESP. Stop, failure and runtime retirement also clean it up. Requires API 33. |
| `mc.cursor_item()` | Copies the stack attached to the inventory cursor, with the same fields as `mc.held_item()`. Returns `nil` when empty or without a player/world. The query runs on the client thread and rejects changed player/world context. Requires API 31. |
| `mc.inventory_snapshot()` | One client-task copy of `selected_slot`, occupied `inventory` and `armor` arrays, optional `held_item` and optional `cursor_item`. Item records include metadata and registry identity; occupied slot records include actual zero-based inventory/armor `slot` indices. Returns nil without a player; a stable absent world is supported. Rejects changed player/world or malformed item/slot state. Requires API 35. |
| `mc.container_nbt(window_id, slot)` | Copies typed stack NBT from an actual container slot number, with the same bounds and format as item_nbt. Requires window ID 0–127 and slot number 0–32767. Rejects a changed container, mismatched window, missing/duplicate slot numbers or containers over 128 slots. Returns nil for no player/world/container, an empty slot or absent tag compound. Requires API 35. |
| `mc.stop_using_item()` | Calls the normal controller release-use action and server notification on the client thread. Returns nil. Requires stable player/world/inventory/selected-slot/held-item context; allowed while a GUI is open. Requires API 35. |
| `mc.drop_item(all?)` | Requests a normal drop from the held hotbar slot on the client thread. The optional boolean defaults to false (one item); true requests the full stack. Returns false for an empty/zero-count held stack, true after the player drop call. Requires stable player/world/inventory/selected slot/held item and no GUI; invalid counts and failed mappings raise errors. Requires API 43. |
| `mc.attack_entity()` | Swings the hand and calls the normal controller attack on the client thread for the captured crosshair entity. Uses the held-item, target, world, screen and normal 3/6-block bounds checks of interact_entity. Returns false for no valid reachable target, true after the controller call; a true result is independent of damage or server acknowledgement. Rechecks player/world/target/screen after the swing. Requires API 42. |
| `mc.interact_entity()` | Interacts with the captured crosshair entity through the normal controller. Checks stable player/world/held item, target object and entity identity; rejects open screens. Dead, self, wrong-world, missing and out-of-reach targets return false. Reach is 3 blocks to the entity bounds, or 6 when the controller reports extended reach. Returns the controller result, not a server acknowledgement. API 49 tries hit-position interaction first and uses generic interaction only when declined, with context checks before fallback. Requires API 35. |
| `mc.open_inventory()` | Opens the normal player inventory GUI through displayGuiScreen on the client thread, including normal GUI initialization. Returns nil. Requires a player/world and no existing GUI; rejects changed context. This opens player inventory rather than a mount or a custom mod inventory. Requires API 35. |
| `mc.block_entities(distance?)` | Dense array of up to 128 nearest active loaded block entities with `x,y,z,distance,class_name` and optional `type_id`. Radius defaults to 64 and must be greater than zero and at most 128. Distance is from player position to block center; ties sort by x/y/z. Returns nil without a world and `[]` when none qualify. Requires API 41. |
| `mc.block_entity(x, y, z, include_nbt?)` | Copies an active loaded block entity with `x,y,z`, `class_name` and optional actual registered `type_id`. The optional boolean defaults to false; true adds typed `nbt` from normal client-side serialization. Uses the same coordinate bounds as mc.block. Returns nil without a world, for unloaded positions or for missing/invalid/stale tiles. Rejects changed player/world, failed mappings, invalid registry labels, serialization failures and oversized NBT. Requires API 40. |
| `mc.item_nbt(source?, slot?)` | Copies the stack tag compound into a typed NBT tree on the client thread. Source defaults to `"held"`; `"inventory"` needs a slot 0–35, `"armor"` a slot 0–3, and `"cursor"` takes no slot. Returns nil for an empty item, absent tag compound or no player/world. Rejects changed context, invalid tags and oversized trees. Requires API 34. |
| `mc.screen_open()` | Whether a Minecraft GUI screen (such as a menu, chat or inventory) is open. Available without a player. Requires API 18. |
| `mc.key_down(key)` | Held state of an uppercase LWJGL key name, such as `A` or `F6`. Returns `false` without a player, without gameplay input focus, or while a screen is open. Invalid names raise an error even when input is suppressed. Requires API 18. |
| `mc.mouse_down(button)` | Held state of a mouse button: 0 left, 1 right, 2 middle, with valid indices from 0 to 15. Returns `false` without a player, without gameplay input focus, while a screen is open, or for a button the device does not have. Requires API 26. |
| `mc.effects()` | Copied active potion effects sorted by numeric ID. Records contain `id`, unlocalized `name`, zero-based `amplifier`, one-based `level`, remaining `duration` in game ticks, `ambient` and `particles` flags. Returns `nil` without a player/world, or an empty JSON array when none are active. Requires API 19. |
| `mc.effect(id)` | A copied effect record for a nonnegative integer ID up to 2147483647, or `nil` when inactive or without a player/world. Requires API 19. |
| `mc.paused()` | Minecraft's game-paused flag, including at menus. An open screen does not always pause gameplay. Requires API 20. |
| `mc.singleplayer()` | Whether an integrated singleplayer server is running, including a world opened to LAN. Available without a player. Requires API 20. |
| `mc.daytime()` | The world provider's daytime state, or `nil` without a player/world. Requires API 20. |
| `mc.difficulty()` | A copied record with numeric `id` and lowercase `name`: 0 `peaceful`, 1 `easy`, 2 `normal`, 3 `hard`. Returns `nil` without a player/world. Requires API 20. |
| `mc.target_entity()` | A copied snapshot of Minecraft's current crosshair entity hit: `id`, Unicode `name`, `position={x,y,z}`, `distance` from the player's base position, and `bounds={min_x,min_y,min_z,max_x,max_y,max_z}`. API 65 adds `hit_position={x,y,z}`, the exact world-space crosshair intersection. Includes players and nonliving entities. Returns `nil` without a player/world, on a non-entity hit, or when the target is dead or belongs to another world. Requires API 21. |
| `mc.hud_message(message)` | Shows local text above the hotbar for 60 GUI ticks. Accepts valid UTF-8, 0 to 256 UTF-16 code units, and no line breaks or NUL bytes. An empty string clears it. Requires a player/world and API 22. |
| `mc.container()` | A copied active container with `window_id` and a `slots` array. Every slot record has the actual container `slot` number and an optional `item` record with the same fields as `mc.held_item()`. Empty slots remain in the array. Returns `nil` without a player/world or active container. Requires API 23. |
| `mc.world()` | One client-thread snapshot of `time`, `total_time`, `raining`, `thundering`, `daytime` and `difficulty={id,name}`. Returns `nil` without a player/world and rejects changed context, failed reads or clocks outside Lua's exact integer range. Requires API 24. |
| `mc.players(distance?)` | Up to 128 nearest other loaded players, sorted by distance. Records contain `uuid`, `id`, Unicode `name`, `position`, `distance`, `health`, `max_health` and world `bounds`. Radius defaults to 64 and must be greater than 0 and at most 128 blocks. Returns `nil` without a player/world or an empty JSON array when none are in range. Requires API 25. |
| `mc.nearest_player(distance?)` | The nearest other loaded-player snapshot, or `nil` when none are in range or no player/world exists. Requires API 25. |
| `mc.player_name()` | Player name, or `nil` when no player exists. |
| `mc.player_uuid()` | Canonical UUID string, or `nil` when no player exists. |
| `mc.position()` | Table with numeric `x`, `y`, `z` fields, or `nil` when no player exists. |
| `mc.block_position()` | Player position floored to integer `x`, `y`, `z` block coordinates, or `nil` without a player. Negative coordinates round down. |
| `mc.block(x, y, z, include_properties?)` | Copies `x,y,z,id,metadata,name,registry_name` in one client task (API 47), including block methods and registry reads. Name is the unlocalized translation key. Optional boolean true adds a `properties` map of stored block-state names to game-serialized strings, including modded values. Defaults to false. Returns nil without a world or for unloaded terrain. Integer bounds: x/z -30000000 to 29999999, y 0 to 255. |
| `mc.biome(x, y, z)` | Biome `id`, Unicode `name`, base `temperature` and `rainfall` at a loaded block position. Returns `nil` without a player/world or when unloaded. Uses the same coordinate bounds as `mc.block`. Requires API 17. |
| `mc.light(x, y, z)` | Combined neighbor-aware light level from 0 to 15 at a loaded block position, or `nil` without a player/world or when unloaded. Includes the world's skylight subtraction; it is not a raw sky/block-light split. Requires API 17. |
| `mc.target_block(distance?)` | Ray traces blocks on the client thread and returns integer hit `x`, `y`, `z` coordinates. API 65 adds `face` (`down`, `up`, `north`, `south`, `west`, `east`) and `hit_position={x,y,z}` in world space. Returns `nil` for a miss, an entity result, or no world. Distance defaults to 5 and must be greater than 0 and at most 128 blocks. |
| `mc.health()` | Health points (normally 20 at full health), or `nil` when no player exists. |
| `mc.max_health()` | Maximum health points including modifiers, or `nil` without a player. |
| `mc.eye_height()` | Eye height above the player position, or `nil` without a player. Reflects the game method, including posture changes. |
| `mc.eye_position()` | Table with `x`, `y`, `z` eye coordinates, or `nil` without a player. Position and eye height come from separate reads. |
| `mc.look_direction()` | Unit vector with `x`, `y`, `z`, derived from current yaw and pitch. Returns `nil` without a player. Yaw zero faces +Z; positive pitch looks down. |
| `mc.alive()` | Whether the local player is alive, or `nil` without a player. |
| `mc.in_water()` | Whether the player is in water, or `nil` without a player. |
| `mc.in_lava()` | Whether the player is in lava, or `nil` without a player. |
| `mc.burning()` | Whether the player is burning, or `nil` without a player. |
| `mc.ticks_existed()` | Player entity age in game ticks, or `nil` without a player. |
| `mc.hurt_time()` | Remaining hurt animation timer in game ticks, or `nil` without a player. |
| `mc.rotation()` | Table with numeric `yaw`, `pitch` in degrees, or `nil` when no player exists. |
| `mc.velocity()` | Table with numeric `x`, `y`, `z` motion in blocks per game tick, or `nil` when no player exists. |
| `mc.on_ground()` | Boolean ground status, or `nil` when no player exists. `false` means airborne. |
| `mc.food_level()` | Food points from 0 to 20, or `nil` when no player exists. |
| `mc.saturation()` | Food saturation points, or `nil` without a player. Requires runtime API 11. |
| `mc.fall_distance()` | Accumulated fall distance in blocks, or `nil` without a player. Requires API 12. |
| `mc.air()` | Player air counter, normally 300 when full; may be negative while drowning. Returns `nil` without a player. Requires API 12. |
| `mc.creative()` | Creative-mode capability flag, or `nil` without a player. Requires API 12. |
| `mc.flying()` | Whether the player flight capability is active, or `nil` without a player. An airborne player is not necessarily flying. Requires API 12. |
| `mc.allow_flying()` | Whether the player is permitted to fly, or `nil` without a player. Reads the capability without changing it. Requires API 12. |
| `mc.absorption()` | Absorption health points, separate from normal health and maximum health. Returns `nil` without a player. Requires API 14. |
| `mc.using_item()` | Whether the player is currently using an item. Returns `nil` without a player. Requires API 14. |
| `mc.item_use_ticks()` | Elapsed ticks in the current item-use action; zero when idle, or `nil` without a player. Requires API 14. |
| `mc.item_use_remaining()` | Remaining ticks in the current item-use action; zero when idle, or `nil` without a player. Requires API 14. |
| `mc.sleeping()` | Whether the player is sleeping, or `nil` without a player. Requires API 14. |
| `mc.selected_slot()` | Selected hotbar index from 0 to 8 (0 is the first slot), or `nil` when no player exists. |
| `mc.select_slot(slot)` | Selects hotbar slot 0 to 8 on the client thread. Requires a player; raises on invalid indices. Returns after changing the client index; server synchronization follows the client's normal update. |
| `mc.local_message(message)` | Displays text in local Minecraft chat on the client thread. Requires a player, valid UTF-8, 1 to 4096 UTF-16 code units, and no NUL bytes. Supports newlines and sends no chat packet. |
| `mc.held_item()` | Table with `name` (display name), `count` (stack size), and `damage` (raw item damage/metadata), or `nil` for an empty hand or when no player exists. API 13 adds the item details described below. |
| `mc.inventory_slot(slot)` | Same item details for slot 0–35. Slots 0–8 are the hotbar. Empty slots return `nil`; invalid indices raise an error. |
| `mc.armor_slot(slot)` | Same item details for equipped armor: 0 boots, 1 leggings, 2 chestplate, 3 helmet. Empty slots and missing players return `nil`. Invalid indices raise an error. Requires API 13. |
| `mc.mob_esp(distance?)` | Refreshes this script's mob boxes and distance labels. Returns projected mob count (0–128). Radius defaults to 64 and must be greater than 0 and at most 128 blocks. Requires managed Execute and API 15. |
| `mc.clear_esp()` | Removes this script's mob overlay. Safe to call repeatedly. Requires API 15. |
| `mc.mobs(distance?)` | Up to 128 living-mob snapshots sorted nearest first, including offscreen mobs. Radius defaults to 64 and must be greater than 0 and at most 128 blocks. Returns `nil` without a player/world and an empty array when none are in range. Requires API 16. |
| `mc.nearest_mob(distance?)` | The nearest snapshot from `mc.mobs(distance)`, or `nil` if none are in range or no player/world exists. Requires API 16. |
| `mc.inventory()` | Dense array of occupied slots, each with `slot`, `name`, `count`, `damage`. Returns `nil` without a player. |
| `mc.player()` | Table with `name`, `uuid`, `position`, `health`, `max_health`, `eye_height`, `rotation`, `velocity`, `on_ground`, `food_level`, `saturation`, `selected_slot`, `held_item`, `dimension`, `sprinting`, `sneaking`, `armor`, `experience`, `alive`, `in_water`, `in_lava`, `burning`, `ticks_existed`, `hurt_time`, `fall_distance`, `air`, `creative`, `flying`, `allow_flying`, `absorption`, `using_item`, `item_use_ticks`, `item_use_remaining`, and `sleeping`. Returns `nil` without a player. API 37 copies all fields, including held-item metadata, in one client-thread task. The captured player/world must still match; changed context, failures or a stalled client task raise an error. No NBT is copied; a stable absent world is supported. |
| `mc.dimension()` | Player dimension ID: -1 Nether, 0 Overworld, 1 End for vanilla worlds, or `nil` when no player exists. Custom dimensions can have other IDs. |
| `mc.sprinting()` | Whether the player is sprinting, or `nil` when no player exists. |
| `mc.sneaking()` | Whether the player is sneaking, or `nil` when no player exists. |
| `mc.armor()` | Total armor points (normally 0 to 20), or `nil` when no player exists. Zero is valid. |
| `mc.experience()` | Table with `level`, `total` (stored XP counter), and `progress` (fraction toward the next level, 0 to 1), or `nil` when no player exists. The stored counter is not a computed lifetime XP total. |
| `mc.world_time()` | Current world clock in ticks, or `nil` when no player or world exists. `time % 24000` gives the time of day. This is not the total elapsed world time. |
| `mc.world_total_time()` | Total elapsed world ticks, or `nil` without a player/world. Values outside Lua's exact integer range raise an error. Requires API 11. |
| `mc.raining()` | Global world rain status, or `nil` without a player/world. Does not indicate whether rain falls in the player's biome. Requires API 11. |
| `mc.thundering()` | Global world thunder status, or `nil` without a player/world. Requires API 11. |
| `mc.fps()` | Client FPS counter, available at the menu too. May return 0 during startup. |
| `mc.chat(message)` | Queues chat on Minecraft's client thread and waits for completion. Requires a player, valid UTF-8, and one non-empty line of at most 100 UTF-16 code units. |

Player reads report a mapping error when a player exists but a required field or method cannot be resolved. The game may change between separate API calls.

API 36 consolidates the group/diff helpers: use `minecraft.inventory_groups(items, nil, "registry")` and `minecraft.inventory_diff(before, after, nil, "registry")`. Their default name mode remains compatible. The API 35 names `minecraft.inventory_groups_by_registry(items, capacity?)` and `minecraft.inventory_diff_by_registry(before, after, capacity?)` remain deprecated forwarding aliases for existing scripts; completion suggestions hide them and new examples use the canonical functions. They share one implementation rather than parallel helper bodies.

Item metadata for inventory, armor, cursor and container snapshots now shares one Java copier and native decoder, with cached member lookups and no cached player/world/item handles. Lightweight single-item getters remain distinct from queued snapshots, including their failure/timing behavior. API 39 also caches item, block and entity registry reflection members, removing repeated alias searches for each copied record. It reads the current registry object, item ID and registry label on every call; registry changes and invalid/unregistered data remain observable. Cached registry methods use the declared base type so registry replacements and subclass overrides continue to work. Local-player snapshot class/member bindings are also cached by their owner classes; player, world, item and field values remain fresh per request.

API 38 extends the existing `mc.project(objects, kind?)`: kind defaults to `"point"`; `"box"` takes `{min_x,min_y,min_z,max_x,max_y,max_z}` bounds instead of points. It returns `{width,height,boxes}` with matching input order. Visible box records have `visible=true,x,y,width,height`; invisible records contain only `visible=false`. Rectangles are clipped to the viewport and near/far planes, including boxes that cross the camera near plane. Minimum bounds must not exceed maximum bounds; degenerate projections are invisible. Empty input produces `boxes=[]`. Use this for custom block/entity outlines; it shares the existing ESP clipping math and adds no second projection function. See [target outline](../../examples/target-outline.lua).

Projection is a data query, independent of drawing. Coordinates must be finite numbers from -30000000 to 30000000; unknown/invisible points retain their array position but omit x/y/depth. The query rejects changed player/world context, malformed matrices and non-finite camera positions. A camera with an unavailable buffer, zero viewport or nonzero viewport origin is treated as not ready. Projection uses the last render's matrices and camera position, so it can lag movement until the next render. Its width/height are the render viewport; check them against mc.window() before combining results with drawing. Mob ESP and mc.project() share the same camera and projection implementation. See [world marker](../../examples/world-marker.lua).

API 35 makes `mc.inventory()` return the inventory part of a single `mc.inventory_snapshot()` client task, replacing separate per-slot reads. The full snapshot also copies selected slot, armor, held item and cursor without NBT work. Arrays contain occupied records sorted by their zero-based `slot` fields; armor slots are 0 boots, 1 leggings, 2 chestplate, 3 helmet. The full snapshot is coherent with normal client-thread updates, and API 37 also makes mc.player() internally coherent. Separate calls can still span game updates. See [inventory snapshots and diffs](../../examples/inventory-snapshot.lua).

API 35 adds `registry_name` to mc.block() results without changing the existing unlocalized `name`. Mob, other-player and crosshair-entity records add optional `type_name` from EntityList and a `class_name` fallback. Entity type labels are returned exactly as the game registers them: Minecraft 1.8.9 uses legacy labels such as Pig, and mod labels may use other conventions. Unregistered entities and players may omit type_name; class names depend on the client namespace and mod build. No entity namespace is fabricated. See [type identifiers](../../examples/type-identifiers.lua).

`mc.container_nbt(window_id, slot)` uses the actual container slot number rather than its array position. It captures container identity before queueing and checks identity, window and slot mapping again on the client thread; a container replacement with the same window ID is rejected. It uses the same bounded, read-only serializer as item_nbt. See [container-slot NBT](../../examples/container-slot-nbt.lua) and [more interactions](../../examples/more-interactions.lua).

API 33 adds numeric `id` and namespaced `registry_name` to every nonempty item record, including inventory, armor, held items, containers and cursor stacks. Identity comes from the running game's item registry, including registered mod items and subclasses. No vanilla item list or vanilla ID ceiling is used. Prefer registry_name in saved scripts because numeric IDs can change between modpacks or worlds. Display name and damage/durability fields remain available. Item metadata records omit NBT; API 34 exposes stack tag compounds separately through `mc.item_nbt()`. Mod capabilities outside the stack tag compound and full item serialization are not provided. Support still depends on the documented Minecraft 1.8.9 client mappings. Unregistered items or failed registry reads raise an error instead of inventing an identity. See [item registry](../../examples/item-registry.lua).

API 68 adds [player status events](#player-status-events) with shared sampling and script-owned subscriptions.

API 69 extends events with world weather/daytime/difficulty changes and bounded block watchers. API 70 adds movement, player-state and inventory events through the same subscriptions.

API 71 adds scoreboard/sidebar changes and UUID-based tab-list entry events through the shared sampler.

API 72 adds crosshair target selection and local biome/light changes through the same event subscriptions.

API 73 adds nearby living-mob and other-player appearance/disappearance events using the existing bounded snapshots.

API 78 adds Minecraft font options to the existing drawing, measurement, wrapping and truncation APIs, with cached glyph images and resource-reload invalidation.

API 77 adds game-rendered item icons through the existing image handles and image drawing command.

API 76 adds general block raycasting and terrain line-of-sight queries between supplied points.

API 75 adds copied display settings, game-resource translations, and offline legacy formatting removal.

API 74 adds event discovery/counts/bulk cleanup and velocity, air, absorption, maximum-health and sleeping changes. It also releases unused event baselines and retains only needed fields in player, inventory and sidebar-only snapshots. See the [API 74 GC and validation report](../../docs/event-api74-gc-validation.md).

The [API 73 validation report](../../docs/event-api73-validation.md) records entity tests, isolated lifecycle stress and paired Lua fixture timings, including dense-workload memory pressure and the native/live checks still required.

API 67 adds [LZ4/Zstandard frame compression](#compression) through the canonical `compression` module.

API 66 adds [registered crafting recipes](#crafting-recipes) and inventory-aware planning through the existing recipe helpers.

API 65 adds [connection and tab-list snapshots](#connections-and-tab-list) and exact hit positions/block faces on the existing target queries.

API 64 adds scoreboard/team snapshots and incoming chat events. See [scoreboards and teams](#scoreboards-and-teams) and [chat-message events](#chat-message-events).

API 63 adds per-script profiling in Problems and a configurable Lua memory guard in Settings. See [profiling and memory guard](#profiling-and-memory-guard).

API 62 adds binary data utilities and owned input. See [binary data utilities](#binary-data-utilities) and [owned input](#owned-input).

API 61 adds loaded registry queries and script-owned local sound playback. See [registries and sound](#registries-and-sound).

API 60 adds the packets module: current PLAY-connection capture, serverbound sends and incoming/outgoing cancellation rules. It uses Java Netty handlers with no Lua/native callbacks on the network thread, and removes owned handlers on Stop/failure/reload. See [Minecraft packets](#minecraft-packets).

API 59 adds workspace files, script-scoped config profiles and richer drawing through the existing overlay backend. See [workspace files and configuration](#workspace-files-and-configuration) and [richer drawing](#richer-drawing).

API 58 adds HTTP/HTTPS and a LuaSocket-style TCP/UDP module, with cooperative waits, certificate verification, explicit redirects, bounded payloads and run/task-owned cancellation. `http.get` and `http.post` share `http.request`; socket methods share the same nonblocking backend. See [HTTP and sockets](#http-and-sockets).

API 57 makes the existing `mc.target_entity()` use cached canonical Entity, hit and bounds members while copying fresh values on each call. Virtual mod methods still run normally; subclass fields with the same names cannot redirect position/bounds reads. It checks the captured player/world after liveness and at the end, plus hit object/kind/entity identity and the target's world. A target that already belongs to another world returns nil; a context change during callbacks fails the query instead of returning mixed data. The copied record and function signature stay unchanged. No new entity-query alias is added.

API 56 adds `mc.blocks(positions,include_properties?)` for scripts surveying several positions. It schedules one client task for the batch and shares the point query's mapping cache, loaded-chunk guard, block/property copier and native decoder. Results preserve order, including repeated positions; unloaded entries are false rather than holes, so `ipairs`, length and JSON arrays remain useful. A loaded air block has ID zero and its normal registry name. Player/world changes, mapping failures or malformed metadata fail the whole query without returning partial results. Values are copied in one client task; mod callbacks can still change block state during a query. Optional property work is skipped by default, and normal script memory/instruction limits still apply to processing the result. See [block layer survey](../../examples/block-survey.lua).

API 55 extends `mc.click_slot` with an optional action instead of adding drop-slot or collect-stack aliases. `"pickup"` preserves existing left/right clicks. `"drop"` requests Minecraft's normal single-item/whole-stack slot drop, which does nothing while the cursor carries an item. `"collect"` uses normal double-click merging onto the carried stack, up to its stack limit; use an empty target slot and button 0 for forward traversal or 1 for reverse. Slot permissions, matching item/NBT rules, mod hooks and server reconciliation remain Minecraft's responsibility. Both modes share the existing queued window/container/slot checks and return nil after the controller call, including a legitimate no-op. See [collect a cursor stack](../../examples/collect-stack.lua).

API 54 adds `mc.type_gui(text,key?)` as one keyboard-input API for GUI text and an optional control-key event. Text is dispatched as UTF-16 characters with key code zero; the optional named key is dispatched afterward with a NUL character. Use an empty string for a key-only event, such as RETURN, ESCAPE, BACK or TAB. The GUI may ignore input; the return value counts dispatched events, without claiming accepted text. Screen/size identity is checked before each event, preventing remaining text or the trailing key from reaching a replacement GUI. Held keyboard state and OS input are unchanged. See [GUI text](../../examples/gui-type.lua).

API 53 adds `mc.click_gui(x,y,button?)` for one programmatic GUI click in scaled GUI units, including menus. It invokes `mouseClicked` and `mouseReleased` with virtual mod overrides, preserves the captured screen and dimensions, and releases after a failed press when the same screen remains open. If the press closes/replaces the screen, release is skipped. A secondary release failure does not mask the press failure. This calls screen handlers directly; it does not move the OS pointer or synthesize held LWJGL input state. A true result reports dispatch, including empty-space or disabled-button requests. The bounded-integer parser and boxed-boolean reader are shared with existing actions. See [GUI click](../../examples/gui-click.lua).

API 52 extends `mc.screen(true)` with a dense `buttons` array (empty is `[]`), preserving standard button-list order and duplicate IDs. Records have `id,x,y,width,height,enabled,visible` and optional `label`; coordinates use scaled GUI units. Negative IDs/positions and empty labels are preserved; a null game label is omitted. The opt-in scan is limited to 256 standard GuiButton entries, with labels up to 1024 UTF-16 units and button dimensions from 0 to 32768. Malformed entries, invalid Unicode, changed screen/list identity and oversized lists/labels raise errors. Standard mod button subclasses are supported through canonical fields; custom widget trees outside the standard list are not inspected. The default query never reads the button list. See [GUI buttons](../../examples/gui-buttons.lua).

API 51 adds scaled GUI `width` and `height` to the existing `mc.screen()` snapshot, alongside `class_name` and optional `window_id`. These use the active screen coordinate space, while `mc.window()` remains display pixels. Zero sizes are accepted during GUI initialization; malformed sizes raise errors. Bindings are cached on canonical classes so mod subclasses cannot redirect fields by shadowing them. `catfood.on_screen_change` now also observes copied size changes during a resize.

API 50 makes the existing `mc.biome()` and `mc.light()` copy results inside one client task per call, using cached canonical mapping members. Biome metadata no longer escapes as a live game object; zero values, modded biome IDs/climate values and Unicode names are preserved. Both queries retain loaded-terrain guards and reject context changes inside world callbacks. No new query names are added.

API 49 extends `mc.interact_entity()` to call the normal hit-position interaction first (armor stands and modded parts), then the generic interaction only when the first call returns false. It preserves the captured entity/hit-vector and held-item checks, rejects missing/nonfinite hit positions, resolves both controller methods before acting, and rechecks player/world/inventory/slot/held item/screen/controller/target/hit identity before fallback. A handled hit returns true without a generic request. No new interaction alias is added.

API 48 copies `mc.target_block()` hit coordinates inside its client task, rejects player/world changes during ray/position callbacks, and caches mapping members. The public result stays `{x,y,z}` or nil. It also adds optional `align="left"|"center"|"right"` to text commands in `mc.draw`: x is the chosen horizontal anchor, with top-aligned y. Existing text defaults to left alignment. No new function names are added.

API 47 extends the existing `mc.block` with optional property copying and moves all block detail reads into its client task. `mc.block(x,y,z,true).properties` contains strings such as `facing="north"`, `powered="false"` and mod-defined serialized values; an empty state returns `{}`. Up to 64 properties are copied, with names up to 256 and values up to 1024 UTF-16 code units; empty/control-containing/invalid-Unicode strings, duplicate names and invalid maps raise errors. These are stored listed block-state properties, without computing neighbor-dependent render state or reading block-entity NBT. Ordinary three-argument calls skip property serialization. Metadata failures now report the original game exception through the scheduled-query error. See [target block](../../examples/target-block.lua).

API 46 caches method bindings in the existing `mc.world()` and `mc.effects()` tasks. Each call still copies fresh values, supports virtual mod methods, and rejects player/world changes through the end of the task. No new function names or game objects are added to Lua.

API 45 adds `mc.set_rotation(yaw, pitch)` as one view setter, using the existing client-task scheduler and captured player/world guards. It uses cached canonical Entity members, accepts all finite yaw values, validates pitch, and synchronizes the previous render angles with the resulting view. It changes the local view once; it does not run a tracking loop. See [snap view on F7](../../examples/snap-view.lua).

API 44 makes the existing `mc.client()` internally coherent with normal client-thread updates, including FPS, render-size fields and status flags. It remains available at menus and during player/world replacement, uses cached class/member bindings, and raises a bounded error for a stalled task or failed mapping. Windows foreground focus is sampled separately after the task; mc.fps() and mc.window() keep their lightweight getter behavior. No new snapshot alias is added.

API 43 adds `mc.drop_item(all?)` through the same captured interaction task. It uses the normal player drop method and supports registered modded stacks without serializing them. A true result reports the method call; inventory changes follow normal server updates and mod hooks. The client player method may return null after sending a request, which is handled independently of the Lua result. The function targets the held hotbar slot. See [drop one item](../../examples/drop-one.lua).

API 42 adds `mc.attack_entity()` through the existing normal interaction task. It resolves both the swing and attack methods before running either, permits an empty hand, and rejects stale context or open screens. It shares the existing entity validation and reach checks with interact_entity. See [one attack](../../examples/attack-once.lua).

API 41 adds `mc.block_entities(distance?)` using the loaded tile list, with a scan limit of 65536 entries and a nearest-result limit of 128. It skips repeated objects/positions, invalid or wrong-world tiles, unloaded terrain and positions outside the usual mc.block bounds. Selected positions reuse the point query's identity logic in the same client task. No NBT serialization runs. Registry failures, malformed lists or changed player/world raise errors. See [loaded block-entity ESP](../../examples/block-entity-esp.lua).

API 40 adds block-entity snapshots for chests and modded machines through `mc.block_entity(x,y,z,include_nbt?)`. Registry labels are preserved exactly, including legacy labels such as `"Chest"` and registered mod labels; unregistered classes omit type_id. Identifiers are limited to 16384 UTF-16 units. Class names follow the launcher namespace. Identity-only queries skip serialization. With true, Minecraft invokes the tile's normal writeToNBT override on a fresh compound, then uses the same bounded typed-NBT copier as stack/container queries. Changes to the captured player/world or tile during serialization fail. Data reflects what the client currently knows; server-only inventory or machine state may be absent. See [block-entity inspection](../../examples/block-entity.lua).

NBT queries return nodes shaped as `{type="compound",value={key={type="int",value=42}}}`. Compound values are string-keyed tables; list values are one-based arrays of typed nodes. Byte/int arrays contain signed numeric values. Byte, short and int scalars are Lua numbers; long scalars are decimal strings to preserve all 64 bits. Finite float/double values are numbers, while non-finite values are the strings `"NaN"`, `"Infinity"`, or `"-Infinity"`. End-tag values use `json.null`. Empty compounds remain `{}` and empty lists/arrays remain `[]` in JSON. Reads are limited to 16 nesting levels below the root, 4096 nodes/array elements in total, 16384 UTF-16 units per string/key and 262144 UTF-16 units of serialized JSON. The usual Lua instruction, memory and execution limits also apply; query only the stacks needed by a script. Invalid Unicode, cycles and unsupported tag IDs fail without truncation. Stack/container NBT copies `ItemStack.getTagCompound()`; block-entity NBT copies normal client-side tile serialization. Returned nodes are data copies. See [item NBT](../../examples/item-nbt.lua).

Item and block interactions use the normal controller, which dispatches item/block behavior supplied by the game and mods. They do not add support for arbitrary mod GUIs, custom network protocols or Minecraft versions. See [item interactions](../../examples/item-interactions.lua).

`catfood.on_screen_change(fn, interval?)` and `catfood.on_container_change(fn, interval?)` call `fn(current, previous)` on the first observation and subsequent copied-snapshot changes. Screen intervals default to 0.1 seconds; container intervals default to 0.25 seconds. They return the usual connection with `disconnect()`; Stop removes both. They keep observing while a GUI is open. These are polling subscriptions: transitions between samples, replacement objects with identical snapshot data, and changes to unexposed mod state are not reported. Callback edits to a snapshot do not change the game or future comparison state. See [container events](../../examples/container-events.lua).

Drawing commands are dense array entries with `type="line"|"box"|"text"`, integer `x,y`, optional opaque `color="#RRGGBB"` and optional stroke `width` from 1 to 8. Lines/boxes also require `x2,y2`; box bounds must be positive, and `filled=true` fills the box. Text requires one-line UTF-8 `text` of at most 256 UTF-16 code units and uses the system GUI font. API 48 adds optional `align="left"` (default), `"center"` or `"right"`; x anchors the text at its left edge, midpoint or right edge, while y remains the top. Coordinates range from -32768 to 32768 and are clipped by the display. API 59 custom drawing uses per-pixel alpha, including visible black; older runtimes used a black transparency key. See [richer drawing](#richer-drawing). Refresh before 300 ms elapses to keep the frame visible. Rendering follows the same game foreground/minimize/viewport guards and windowed/borderless limitation as mob ESP. Frames and ownership are separate, so custom drawing and mob ESP can coexist. See [custom HUD](../../examples/custom-hud.lua).

API 13 enriches every item returned by `mc.held_item()`, `mc.inventory_slot()`, `mc.inventory()`, `mc.armor_slot()`, and `mc.player().held_item` with `max_stack` (the item's stack limit), `max_damage` (maximum durability), and `damageable` (the game's stack-damageability result, including unbreakable status). Damageable items also have `durability`, computed as `max_damage - damage` and clipped to `[0, max_damage]`. Non-damageable items omit `durability`; their raw `damage` may represent a subtype rather than wear. Reading these values does not alter items or equipment.

Mob snapshots contain `id` (the game's entity ID), `name`, `position={x,y,z}`, `distance` from the local player's base position, `health`, `max_health`, and `bounds={min_x,min_y,min_z,max_x,max_y,max_z}` in world coordinates. They are copied records, not live entity handles. The query runs on the client thread, rejects changed player/world context, examines at most 16,384 loaded entries, and selects the nearest 128 living mobs. Players, armor stands, and dropped items are excluded; no chunks are loaded. It does not require camera matrices or create an overlay. Dead, out-of-range and non-finite-distance entities are skipped; failed reads and invalid snapshot fields raise an error. See [mob radar](../../examples/mob-radar.lua).

Container writes validate the requested window and slot on the client thread and require the same container object captured when the request was made. This rejects queued clicks after a menu switch, including a replacement container with the same window ID. Use the `window_id` and slot numbers from a fresh `mc.container()` snapshot. These calls use normal Minecraft inventory handling; server reconciliation can change the result. See [quick move](../../examples/quick-move.lua), which acts on the first occupied slot, including player inventory slots. Execute it while a container is open; gameplay key callbacks are suppressed inside GUI screens.

Container close also checks the captured GUI screen and its container, and rejects a carried cursor stack before invoking Minecraft's normal close action. Place the cursor item first; closing a screen can otherwise clear it. See [close container](../../examples/close-container.lua).

Hand swings and sprint writes use the client scheduling queue and reject changed player/world context before running. Failed or timed-out tasks report errors; Stop cancels their pending wait using the same mechanism as other scheduled actions. See [swing on a key](../../examples/swing-on-key.lua).

Player queries copy the world's loaded-player list on the client thread, exclude the local player and dead or stale-world entries, examine at most 16,384 entries and select the nearest 128 players. They do not request unloaded players or the server's full player list. UUIDs identify copied records; they are not live handles. See [player radar](../../examples/player-radar.lua).

World snapshots read related fields in one client task, so another game update cannot run between those reads. They return copied difficulty metadata and preserve both true and false flags. See [world snapshot](../../examples/world-snapshot.lua).

Container snapshots run on the client thread and include at most 128 slots; larger containers and malformed records raise an error. The active container is normally the player inventory even when no GUI is open. A slot's number is its container ID, not a Lua array index or the player inventory index used by `mc.inventory_slot`. Empty slots have no `item` field, and an empty slot array encodes as `[]`. Item metadata is copied while the query runs, without retaining live item handles. See [container status](../../examples/container-status.lua).

HUD messages run on the client thread and reject changed player/world context before writing. They use Minecraft's shared hotbar notification; another game notification or script can overwrite the text. A message expires after 60 GUI updates, and Stop ends script refreshes while the last message fades naturally. See [health HUD](../../examples/health-hud.lua).

Entity-target queries run on the client thread, use the renderer's existing `objectMouseOver` result, and reject changed player/world context. They do not extend reach or perform a new ray trace. The result can lag camera movement until Minecraft updates its picking result. See [crosshair entity](../../examples/target-entity.lua).

Potion-effect queries copy the active collection on the client thread, reject changed player/world context, and support at most 256 effects. Oversized collections, duplicate IDs and invalid fields raise errors. Names are Minecraft translation keys, such as `potion.moveSpeed`; durations are ticks, not seconds. A level is the amplifier plus one. See [potion status](../../examples/potion-status.lua).

Biome and light queries use the client scheduling queue and `isBlockLoaded(position, false)` before reading. They reject changed player/world context and do not generate chunks. Biome temperature and rainfall are the biome's base metadata, not height-adjusted temperature or a current weather reading. See [environment status](../../examples/environment-status.lua).

`examples/player-status.lua` reads player status without changing the world. Each Execute creates a fresh isolated Lua state. A script that registers callbacks keeps that state and its globals until its last callback disconnects, it fails, or it is stopped. Separate runs do not share globals.

Verification: 601 disposable Java fixture scenarios exercise the game bindings using OneClient, named, and Lunar/vanilla namespaces. These establish compatibility with the supplied profiles rather than every launcher build. Automated action tests stay in fixtures.

Live Lunar API 26 checks passed for player/world/container snapshots, biome/light, empty potion effects, nearby mobs, local-player exclusion, held input reads, inventory/equipment and loaded/unloaded block reads. The HUD was visible to the user; managed ESP returned projected mobs while the player moved. Live feedback exposed excess overlay repainting; runtime 0.26.1 caches its drawing surface and repaints when frames or window geometry change. Pixel, resize and GDI cleanup tests plus 27 input/ESP fixture scenarios pass after that change. The optimized projection path caches reflection members and reuses projection scratch arrays. Two thousand deterministic comparisons preserve the previous clipping results. `mc.window_focused()` lets scripts pause work or measurements while Minecraft is behind another app. The focused-game FPS comparison has not been completed.

Live OneClient 1.8.9 checks with runtime 0.4.0 passed for player name/UUID, health limits, movement, eye/look helpers, environment flags, entity age, hurt timer, food, armor, experience, dimension, world time, FPS, snapshots, and inventory. One occupied inventory slot returned valid item fields; an empty held item returned nil. Block reads returned pistons (ID 33, metadata 1) and air (ID 0); a 128-block ray hit dirt (ID 3), while a shorter ray missed. A distant unloaded position returned nil. The read-only target-block example also ran successfully. Earlier menu checks covered nil player values, UTF-8, and JSON helpers.

Runtime 0.6.0 passed live Lunar 1.8.9 checks for position/health reads, a Minecraft health read from a timer, one-shot/repeating timers, self-disconnect, timer-loop budget failure with recovery, tick delivery, LWJGL key registration, and Stop cleanup with a long-delay timer plus tick/key callbacks. Loaded block reads (ID 112), a 128-block ray hit, and rejection of a distant unloaded block also passed. Local-message scheduling and selecting the already-selected hotbar slot returned successfully; visible message delivery and an actual slot change were not checked. An actual focused F6 press was delivered successfully, and its listener was removed afterward. Server chat delivery still needs a live check.

Runtime 0.9.0 passed live OneClient 1.8.9 checks for cancelling a waiting task, repeated cancellation, blocking manual resume of a cancelled thread, a sibling task's Minecraft health read, and current-world join notification. A same-process runtime reload stopped the observers/tasks, rotated the session key, and successfully ran the replacement Lua/JNI worker and task scheduler. Actual world leave and replacement events were not forced in the live world; those are fixture-tested across OneClient, named, and Lunar-style mappings.

Runtime 0.10.0 loaded through a live OneClient upgrade from API 9 to API 10 in the same Minecraft process. Delayed arguments including nil, yielding with `task.wait` inside delayed work, cancellation before the deadline, a delayed Minecraft health read, and Stop cleanup of a pending long delay all passed.

Fixture boundaries include empty hand, Unicode display names, item exceptions, absent world, times above 32-bit integers, time overflow, zero/false player state, and method exceptions with recovery. World cases cover unloaded placeholders, changed world/player, stalled queries, ray misses/entity results, bad block names/metadata, and bounded Unicode exception diagnostics. Direction helpers cover cardinal headings, vertical views, and wrapped yaw. Name conversion covers long names with split surrogate pairs and NUL, malformed names, allocation-quota exhaustion, and empty names.

Item damage is the stored item value rather than remaining durability; it can represent variants. World times outside Lua's exact integer range raise an error. Experience total is the stored counter rather than a computed lifetime total.

## Crafting recipes

API 66 adds `mc.recipes(output?, limit?, offset?)`, returning `recipes,total`. Output is an exact namespaced registry identifier, or nil/empty string for all recipes. Limit defaults to 64 and accepts 1-128; offset defaults to zero and accepts 0-65536. Both are integers. Empty/no-match pages are JSON arrays `[]`. This reads the client's CraftingManager registry in one client task and works at menus. It does not require a player or send a recipe request to the server.

Each record has:

| Field | Meaning |
| --- | --- |
| `index` | One-based position in the current crafting registry. Order matches registry order; it is not a persistent recipe ID. |
| `class_name` | Actual implementation class in the running client's namespace. |
| `kind` | `shaped`, `shapeless`, or `custom`. |
| `supported`, `reason?` | Whether the ingredients can be described. Unsupported recipes use `custom_recipe` or `dynamic_output`; their `ingredients` field is absent. |
| `output?` | Copied normal item metadata, including registry_name, ID, damage and count. Absent when getRecipeOutput returns null. This is the registered preview, not a call to getCraftingResult; NBT is not copied. |
| `width?`, `height?`, `mirrored?` | Shaped dimensions (1-3 each) and horizontal mirror support. Absent for shapeless/custom records. |
| `ingredients?` | Dense array of occupied `{slot,count=1,options}` entries. Slot is a one-based row-major cell within width x height, or a consecutive ingredient number for shapeless recipes. Shaped holes are omitted. |
| `ingredient.options` | Array of `{registry_name,id,damage,wildcard}` alternatives. Wildcard is true for Minecraft's damage value 32767. An empty ore-dictionary choice list is preserved as `[]` and cannot be satisfied. |

Exact vanilla ShapedRecipes/ShapelessRecipes and Forge ShapedOreRecipe/ShapelessOreRecipe classes are described, including modded registered items and ore-dictionary alternatives. Ingredient stackSize is ignored by their matchers: each occupied cell consumes one item, so ingredient count is one. Vanilla shaped recipes support mirroring; Forge's flag is preserved. Custom implementations and subclasses are marked unsupported because inherited fields may not describe their actual matching rules. Vanilla shaped recipes with copyIngredientNBT enabled and null-output recipes are dynamic/unsupported. An output filter cannot find recipes whose registered output is null; list all recipes to inspect those records. A page can include unsupported records with a known output.

Limits are 65536 registered recipes, nine occupied cells per supported recipe, 256 options per cell, and 8192 options per returned page. Registry identifiers are at most 256 UTF-16 units, output display names 4096, and copied text per page 262144 units; text must be valid Unicode with no NUL. Invalid registered items, malformed grids/collections/text, exceeded limits and mapping/callback failures raise errors. A changed player/world, item registry, crafting manager, recipe list or recipe-list entry during the read also fails. Metadata bindings are cached while registry values are read afresh; calls and pages may observe later registrations or replacements. Each page scans registered outputs to compute its matching total; request recipes when needed rather than every render frame.

The existing `minecraft.recipe_plan(recipe,target,available?)` and `minecraft.recipe_capacity(recipe,available)` also accept supported discovered records. In this form, available is a dense array of occupied stack snapshots with `{slot,registry_name,damage,count}`, such as `mc.inventory()`; up to 128 unique slots are accepted. Matching respects metadata/wildcards and allocates shared supplies across alternatives, so overlapping ore choices cannot spend the same item twice. The planner does not mutate supplied tables. Unsupported/custom recipe records raise an error.

Discovered plans return `crafts,produced,extra,craftable`, plus `required` and `missing` arrays of `{ingredient,count}` and `allocations` containing `{ingredient,slot,count}`. Ingredient refers to the recipe cell/ingredient slot; allocation slot refers to the supplied inventory slot. Required includes all ingredients, missing includes positive shortages, and allocations describe available supplies, including a partial allocation when craftable is false. Omitted available means an empty inventory. Capacity returns the same `{crafts,produced}` shape as before. These calculations describe ingredient availability; they do not simulate container remainders, output NBT, free output space, server restrictions or custom matching behavior. Callers using the original `{output_count,ingredients={name=count}}` format keep their original count-map arguments and results.

See [recipe browsing](../../examples/recipes.lua) and [craft one batch of sticks](../../examples/craft-sticks.lua). The crafting example requires the normal player inventory with an empty grid/cursor and enough output space. It uses the discovered layout/allocations, ordinary pickup/right-click/quick-move calls, and checks copied slot/cursor state between actions. It stops on unexpected changes; Stop or failure does not undo completed clicks or clear partially staged items. Observed client changes do not establish server acknowledgement.

`npm run recipes:test` covers all three namespaces, optional Forge presence/absence, menu reads, pagination/filtering, layouts/holes, metadata, ore alternatives, custom/dynamic records, copy isolation, limits, context changes, runtime replacement, and the actual crafting example through mapped controller calls. `npm run helpers:test` includes independent planner/legacy checks. Live Minecraft recipe/crafting verification remains outstanding.

## Connections and tab-list

API 65 adds two read-only, client-thread snapshots:

| Function | Result |
| --- | --- |
| `mc.tab_list()` | Dense array of network roster entries, sorted by UUID. Includes the local player if listed by the connection, players outside loaded chunks, and any fake entries sent by the server. Each entry has `uuid`, `name`, signed `ping` in milliseconds, optional formatted `display_name`, optional `game_mode` and `game_mode_id`. |
| `mc.server()` | `{singleplayer, address?, name?, brand?}` for the current world connection. Address/name come from the client's current ServerData, and are omitted in singleplayer. Brand is the server-supplied brand stored by Minecraft; it may be absent before negotiation or contain mod/proxy information. |

Both return nil without a player, world or play handler. An empty connected roster returns `[]`. These are independent copies of current client state, not queries to a server. `mc.players(distance?)` continues to describe nearby loaded entities, while the tab list describes the network roster. Tab-list order is UUID order, not the visual overlay's team/name ordering or its 80-entry display limit.

`display_name` is the server-provided component resolved through Minecraft's normal formatted-text method, preserving formatting codes. It is absent when no component was supplied; use `display_name or name` for fallback. Team prefixes can be read through `mc.scoreboard()`. Game mode is Minecraft's name (`survival`, `creative`, `adventure`, `spectator`, or the empty string for NOT_SET) with its numeric ID (0-3 or -1); both fields are omitted if the game has not assigned a mode. Ping is the raw signed integer, preserving negative/unknown values. Profile properties, textures and credentials are not copied.

Limits: 4096 roster entries, 256 UTF-16 units per profile name, 4096 per display name, 64 per game-mode label, and 262144 total text units per query. Server address is limited to 1024 units, name/brand to 256. Text must be valid Unicode with no NUL. Duplicate UUIDs, missing profiles/UUIDs, malformed/oversized data, unavailable mappings and a changed player/world/handler during copying raise a Lua error. Server queries also check the current ServerData identity and singleplayer status after reading. Reflection metadata is cached; connection objects and copied values are fetched afresh on every call. Script memory limits apply.

API 65 also extends the existing targeting functions without changing their arguments or original fields: `mc.target_block(distance?)` adds a lowercase `face` and exact `hit_position={x,y,z}`; `mc.target_entity()` adds exact `hit_position`. The former performs the normal block ray trace with the requested distance; the latter copies the current crosshair entity hit. The entity's existing `distance` remains the distance between player/entity base positions. Missing hits still return nil. Missing/non-finite hit vectors or invalid block faces raise errors. These are copied results and do not change targeting or interaction reach.

See [connection info](../../examples/connection-info.lua) and [target details](../../examples/target-details.lua). `npm run connection:test` checks all three mappings, menu starts, singleplayer, null/large rosters, formatting, copy isolation, reconnect/context guards, and malformed data with recovery. `npm run target:test` checks detailed hits, unchanged calls, canonical vector fields, missing hits and invalid/context-changing reads through each mapping. Live-client verification of these API 65 additions remains outstanding.

## Scoreboards and teams

API 64 adds `mc.scoreboard()`: one client-thread snapshot of the current player's world scoreboard, or nil without a player/world/board. It raises a Lua error for unavailable mappings, invalid data, exceeded copy bounds or a changed player/world/board during the read. Metadata bindings are cached; each read fetches the current game values and returns independent Lua tables, including virtual mod overrides. This API reads state; it does not edit objectives or teams.

| Field | Copied data |
| --- | --- |
| `objectives` | Dense array sorted by name: `{name, display_name, scores}`. Each scores array follows the game's sorted-score collection in reverse, matching the vanilla display's top-to-bottom ordering. Hidden `#` entries remain available here. |
| Score entry | `{name, value, text, team}`. Name is the raw score-holder string (which can be a player, fake entry or empty spacer); value is signed integer points. Text is the game's team-formatted name, including section-sign formatting. Team is the registered name or nil. |
| `teams` | Dense array sorted by registered name: `{name, display_name, prefix, suffix, color, color_index, friendly_fire, see_invisible, members}`. Members is a sorted dense array of member names. See_invisible is the friendly-invisible-teammate flag. Color is Minecraft's friendly format name; color_index is -1 (no color) or 0..15. |
| `displays` | Dense list of occupied display slots, each `{slot, objective}`, sorted by slot. Slot numbers are 0..18, separate from Lua array indices. |
| `sidebar` | Nil when no sidebar objective is selected; otherwise `{slot, objective, title, lines}`. Lines use the score-entry shape. The local team's color-specific slot (3 + color index) takes precedence when occupied; otherwise slot 1 is used. |

Sidebar lines exclude names starting with `#` and follow vanilla 1.8.9 clipping/order. In that version, clipping a filtered list of more than 15 visible entries uses the original score count, including hidden entries, when computing the skip. This can leave fewer than 15 visible lines. The snapshot follows that behavior. The selected objective/title can exist with an empty lines array.

Limits are 128 objectives, 128 teams, 4096 score entries total across objectives, and 4096 members total across teams. Every copied text field is at most 256 UTF-16 units with valid Unicode and no NUL; the snapshot text validation budget is 1,048,576 UTF-16 units. The Lua memory guard also applies. Empty protocol-valid objective/team/score/member names are preserved. Empty arrays retain JSON array identity. A new call observes registry/value replacements instead of reusing previous world data.

See [scoreboard example](../../examples/scoreboard.lua). `npm run scoreboard:test` checks all three mapping profiles and a menu start, including sidebar selection/clipping, empty names, mod formatting, live changes, isolated copies, malformed/oversized collections and context changes with recovery.

## Player status events

API 68 adds `events`, also available as `require("events")`. These are observed local player transitions, sampled in one client-thread query every 100 ms per script. All subscriptions in the run share the same sampler and one existing timer callback slot. Managed Execute is required; subscriptions may be registered at menus before joining a world.

| Function | Result |
| --- | --- |
| `events.on(event, callback)` | A script-owned subscription with idempotent `disconnect()`. |
| `events.once(event, callback)` | The same subscription, removed before its first callback. |
| `events.off(subscription)` | True if removed, false if already inactive. Invalid or foreign handles raise errors. |
| `events.watch_blocks(positions, callback)` | API 69: watches a copied dense array of block coordinates. Returns the same disconnectable subscription type. |
| `events.names()` | API 74: a fresh sorted array of names accepted by on/once. Does not include watch_blocks, which is a separate function. No game query or subscription is created. |
| `events.stats()` | API 74: a fresh `{subscriptions,watched_blocks,sampling,by_event}` table. Counts cover this run's event subscriptions only; by_event uses `watch_blocks` for block-watch subscriptions. Zero-count keys are omitted. Sampling means the shared timer exists, not that a player/world is present. |
| `events.clear()` | API 74: disconnects all current named events and block watchers in this run, returning the number removed. Suppresses their pending deliveries and frees their subscription/position quotas. Idempotent: zero when already empty. Other catfood callbacks and tasks are unaffected. |

These event names are implemented:

| Event | Payload |
| --- | --- |
| `healthChange`, `hungerChange`, `armorChange` | `{previous=number,current=number}` in the game's normal displayed units. |
| `experienceChange` | `{previous,current}` for the XP-bar fraction (0-1). |
| `levelChange` | `{previous,current}` for the displayed XP level. |
| `hotbarSelectionChange` | `{previous,current}` using 1-9, as specified by the Events draft. Existing mc.selected_slot/select_slot remain 0-8. |
| `effectAdded` | `{id,name,effect?,current}`. |
| `effectRemoved` | `{id,name,effect?,previous}`. |
| `effectChanged` | `{id,name,effect?,previous,current}`. |
| `death`, `respawn` | Empty payload table `{}`. |
| `weatherChange` | API 69: `{previous={raining,thundering},current={raining,thundering}}`. These are global weather flags, independent of local biome precipitation. |
| `daytimeChange` | API 69: `{previous=boolean,current=boolean}` from the world snapshot. |
| `difficultyChange` | API 69: `{previous={id,name},current={id,name}}`. |
| `positionChange` | API 70: `{previous={x,y,z},current={x,y,z}}` in world coordinates. Reports any sampled coordinate difference, including movement and teleports; does not infer a cause. |
| `rotationChange` | API 70: `{previous={yaw,pitch},current={yaw,pitch}}` in degrees, using the same values as `mc.player()`. |
| `sprintingChange`, `sneakingChange` | API 70: `{previous=boolean,current=boolean}` for the respective player flag. |
| `groundChange` | API 70: `{previous=boolean,current=boolean}` for `on_ground`; false does not necessarily mean a jump. |
| `waterChange`, `lavaChange`, `burningChange` | API 70: `{previous=boolean,current=boolean}` for `in_water`, `in_lava`, and `burning`, respectively. |
| `usingItemChange`, `flyingChange` | API 70: `{previous=boolean,current=boolean}` for `using_item` and `flying`. These report observed state, independently of which input or mod caused it. |
| `velocityChange` | API 74: `{previous={x,y,z},current={x,y,z}}` for player motion in blocks per game tick. Compares exact sampled values, independently of the cause. |
| `airChange` | API 74: `{previous=number,current=number}` for the player air counter, normally 300 when full and possibly negative while drowning. |
| `absorptionChange`, `maxHealthChange` | API 74: `{previous=number,current=number}` in health points, for absorption and maximum health including modifiers, respectively. |
| `sleepingChange` | API 74: `{previous=boolean,current=boolean}` for the sleeping flag. |
| `inventoryChange` | API 70: `{previous={inventory,armor},current={inventory,armor}}`, using the dense occupied-slot arrays from `mc.inventory_snapshot()`. Each item retains its actual zero-based `slot`. Changes to items or their copied metadata in either array trigger delivery. Empty arrays are valid. |
| `heldItemChange`, `cursorItemChange` | API 70: `{previous,current}` with copied item metadata, or `false` for an empty hand/cursor. Does not include NBT. |
| `scoreboardChange` | API 71: `{previous,current}` containing full `mc.scoreboard()` snapshots. Any copied objective, score, team, display-slot or sidebar difference triggers delivery. |
| `sidebarChange` | API 71: `{previous,current}` containing the selected sidebar snapshot, or `false` when no sidebar is selected. Changes elsewhere in the scoreboard do not trigger this event. |
| `tabPlayerAdded` | API 71: `{uuid,current}` for a newly observed UUID in `mc.tab_list()`. |
| `tabPlayerRemoved` | API 71: `{uuid,previous}` for a UUID no longer in the observed tab list. |
| `tabPlayerChanged` | API 71: `{uuid,previous,current}` when an existing roster entry's copied name, ping, display name or game mode changes. |
| `targetBlockChange` | API 72: `{previous,current}` with full `mc.target_block()` hit records, or `false` for a miss. Triggers when hit coordinates or face change, including acquisition/loss. Uses the existing default 5-block ray trace. |
| `targetEntityChange` | API 72: `{previous,current}` with full `mc.target_entity()` snapshots, or `false` for no entity hit. Triggers when entity ID changes, including acquisition/loss. |
| `biomeChange` | API 72: `{previous,current,previous_position,position}`. Previous/current are biome snapshots (`id,name,temperature,rainfall`) or `false` for unloaded terrain. Positions are integer sampled block coordinates. |
| `lightChange` | API 72: `{previous,current,previous_position,position}`. Previous/current are combined light levels 0-15, or `false` for unloaded terrain. Zero is a valid level. |
| `nearbyEntityAdded` | API 73: `{kind,id,uuid?,current}` for a newly observed nearby entity. Kind is `"mob"` or `"player"`; current is its copied snapshot. UUID is present for players. |
| `nearbyEntityRemoved` | API 73: `{kind,id,uuid?,previous}` for an entity no longer in the nearby snapshots. Previous is its most recent copied snapshot, not a live object or a final death position. |

Nearby event listeners share one `mc.mobs(64)` and one `mc.players(64)` read per sample, independent of listener count. Queries run only with subscribers and return at most 128 living mobs and 128 other loaded players. The local player, armor stands, dropped items and other nonliving entities are excluded. These use the same 100 ms sampler, script budgets and post-query identity recheck as the other events. Neither query loads terrain. The two snapshots need not describe the exact same tick.

Identity combines kind and entity ID; players also include UUID, so a replaced player UUID with the same numeric ID is a removal plus addition. Movement, health/name changes and list reordering alone do not fire these events. Mob IDs reused entirely between observations may be indistinguishable. A quiet initial baseline, absent/missing snapshots or replaced local player/world/UUID suppress synthetic additions/removals on recovery. Both queries must return valid arrays; empty arrays are valid and can produce removals. Removals precede additions, sorted by kind, numeric entity ID, then UUID.

An entity leaving range, falling outside a nearest-128 result, unloading or dying can all appear as a removal. Entering range/loading can appear as an addition. These are not authoritative spawn, despawn or death notifications and do not imply visibility or server acknowledgement. See [nearby entity monitor](../../examples/nearby-entity-monitor.lua).

Each subscribed target event shares one corresponding native query per sample across its listeners. Target events observe selection rather than all changes within a target: moving the intersection within the same block face, moving/renaming the same entity, and changing block metadata at the same selected coordinates do not fire them. Use existing query APIs or block watchers for those values. Entity IDs can be reused, so a replacement with the same ID entirely between samples may go unobserved. The entity query uses Minecraft's existing crosshair hit, which can lag camera movement; the block query performs its normal ray trace. These are separate snapshots and need not agree on one tick or confirm a hit/action.

Biome/light listeners share the movement event group's single `mc.player()` snapshot to locate the player's feet. Coordinates are floored, with y clamped to 0-255. X/z outside the existing block-query bounds skip environmental queries and clear their baseline. Each requested environmental query runs once per sample; unused queries are skipped. Biomes compare their copied metadata, light compares its numeric level: moving within unchanged values does not fire an event. A loaded/unloaded transition does fire, using false for unavailable terrain. No chunks are loaded. Missing player snapshots, out-of-bounds positions and player/world/UUID replacement establish quiet new baselines on recovery. The usual memory/time budgets, identity recheck and sampling limits apply. See [target/environment monitor](../../examples/environment-target-monitor.lua).

Scoreboard and sidebar listeners share one `mc.scoreboard()` query per sample. All tab-list listeners share one `mc.tab_list()` query per sample. These queries are skipped without subscribers, share the existing 100 ms timer and identity recheck, and retain the native snapshot bounds. Scoreboard/roster payload copies and callbacks count toward the run's normal memory/time budgets; large boards or rosters can exceed those budgets.

The first snapshot is a quiet baseline. Missing snapshots, absent players and player/world/UUID replacement reset comparisons without fabricating removals or additions. An empty roster is a valid baseline: entries subsequently appearing generate additions, and a connected roster becoming empty generates removals. Tab records match by UUID; input ordering alone is ignored. Tab events are delivered as removals, additions, then changes, with UUID order within each group. A listener disconnected during a batch is skipped, and once subscriptions are removed before their first invocation.

Tab events describe the network roster, which may include the local player and fake entries. They do not prove that a real player joined/left the server, spawned/despawned nearby, or changed game mode on the server. Changes entirely between samples can be missed. Sidebar comparisons include title, selected objective/slot, lines, formatting and copied score values. Use [scoreboard/roster monitor](../../examples/scoreboard-roster-monitor.lua) as a starting point.

Movement and player-state listeners share one `mc.player()` read per sample. Inventory, held-item and cursor-item listeners share one `mc.inventory_snapshot()` read per sample. Each extra query is skipped when its event group has no subscribers. All retain the shared 100 ms timer and 32-subscription budget; queries and callback work still consume the run's normal time/memory budget. Position and rotation compare exact sampled values, with no minimum-distance/angle threshold.

API 74 keeps only the player fields needed by current listeners (plus position for biome/light sampling), only required inventory/held/cursor sections, and only the sidebar when no full scoreboard listener exists. Removing the final listener for a group immediately releases that group's retained baseline; disconnected block watchers also drop their copied positions. This preserves the independent payload copies delivered to callbacks and does not reclaim values the script intentionally retains. Large native snapshots are still constructed during queries, so this reduces retained references without eliminating all temporary allocation. No forced full collection, collector tuning or change to the memory guard is introduced.

`events.clear()` is safe during a callback: remaining old subscriptions in the current batch are skipped. A new subscription created afterward follows the usual quiet-baseline rule. Stats and discovery return copies, so editing them does not alter the module. Counts do not report memory consumption or JVM/native resources. See [event resource management](../../examples/event-resources.lua).

Player and inventory comparisons reset on player/world/UUID replacement, absent players, and missing snapshots. Initial/replacement state is quiet rather than emitting synthetic movement, pickup or drop events. A sample spanning context replacement is discarded using the same identity recheck as block watchers. The separate queries can observe different game ticks. Inventory events describe copied metadata changes only: NBT-only edits are not observed. Selecting another slot alone does not trigger inventoryChange; use hotbarSelectionChange for slot changes. Switching between indistinguishable stacks does not trigger heldItemChange. No inventory event identifies the source of an item change or guarantees server acceptance. See [player state monitor](../../examples/player-state-monitor.lua).

World events compare the existing `mc.world()` snapshot, only while subscribed. Initial samples and world replacements establish quiet baselines. World clocks advancing do not themselves generate events. Use the existing `catfood.on_world_join/leave` for lifecycle notifications.

`events.watch_blocks` samples all watched positions in one shared `mc.blocks(positions,true)` query every 100 ms. Each callback receives `{changes={...}}`, with changed records in the watch's input order: `{index,position={x,y,z},previous,current}`. The one-based index refers to the supplied positions. Previous/current are full block snapshots including stored properties, or `false` for unloaded terrain; loaded air is a regular block record. Identity, metadata and property changes trigger delivery, including transitions between loaded and unloaded terrain. No changes means no callback. It copies input coordinates at registration and passes independent event copies.

Watchers share the existing 32 event subscriptions and a total of 128 positions per script (duplicates count). Coordinate bounds match `mc.block`. Empty/sparse arrays, invalid coordinates, invalid callbacks and exhausted limits raise errors. All positions are fixed; disconnect and register again to watch a moving region. No terrain is loaded. The first sample, rejoining after player absence, and world replacement establish a fresh baseline. World/player identity is checked again after the separate snapshot queries; a sample spanning a replacement is discarded. Disconnecting frees the position budget immediately. Errors and cleanup follow the event rules below. See [world monitor](../../examples/world-monitor.lua).

These are sampled state changes, not a lossless stream of game updates. Multiple changes between samples can collapse into one change or go unobserved. World and block snapshots are separate client tasks and need not describe the exact same game tick. Use these for client-side tools and displays that tolerate sampling.

Effect previous/current records have `id,name,amplifier,level,duration,ambient,particles` and optional `registry_name`. These use the existing mc.effects copier: amplifier is zero-based, level one-based, and duration is in ticks. Name is Minecraft's unlocalized effect name. The optional top-level `effect` is an actual registered namespaced identifier, including mod entries; it is omitted for unregistered effects. Registry aliases choose the lexicographically first registered label for the ID. Effect changes report amplifier/flags/name/identifier changes and duration increases (refreshes). Ordinary duration countdown and decreases are suppressed. Effects are not read unless at least one effect subscription exists.

The first sample for each subscription establishes a baseline and emits no initial change. Scalar/effect comparisons reset when the player object, world object or UUID changes, or a player/world is absent. Replacing an alive player, changing dimensions or reconnecting therefore does not fabricate status deltas. Death means an observed alive-to-dead transition. Respawn means returning to alive after an observed dead state for the same UUID in the same world; a brief absence of the player with that world still present is supported. A world unload/replacement clears the pending dead state. An initially observed dead player establishes a quiet baseline but can later produce respawn. An alive replacement without an observed dead state does not emit respawn.

Each invocation receives a fresh, editable payload copy, including nested effect records. Editing it changes neither the game, future comparisons nor another listener's payload. Listener delivery for each event follows registration order. World events and block watches are delivered first. Player events follow in this order: original scalar events in the table order, death, movement/state events in the table order, inventory/held/cursor changes, respawn, then effect removals, additions and changes in numeric effect-ID order. Scoreboard changes, sidebar changes and tab-list events follow, then target block, target entity, biome, light and nearby entity changes. Disconnecting during delivery suppresses remaining calls to that listener; newly registered listeners establish their baseline at a later sample. Callbacks cannot yield directly; use task.spawn for work that waits.

A script may own 32 event subscriptions. Invalid names/callbacks, exhausted timer slots, unavailable mappings, invalid data and changed context during sampling raise errors. Sampler errors and callback failures stop the run through the normal runtime error path. Active effects are bounded to 256, effect names/identifiers to 256 UTF-16 units with valid Unicode/no NUL, and the potion registry to 65536 entries. One sampler callback appears in per-script profiling, independently of the number of event subscriptions. Stop, failure, the final unsubscribe and runtime replacement release the sampler's JNI reference and timer. Java retains only weak player/world identity references between samples.

This module implements the listed sampled game events. Existing catfood subscriptions continue to handle world lifecycle, keys/mouse, chat, screen and container snapshots; no forwarding aliases are added here. Sampling can miss transitions between observations and does not confirm combat hits, item transfers or server acknowledgement. A stalled client query fails under the existing scheduling deadline.

See [player event example](../../examples/player-events.lua), stopped with F9 in gameplay or normal Stop. `npm run events:test` checks all three mappings and a menu start: shared sampling, scalar/effect payloads, countdown suppression, registry identities, context resets, death/respawn/reconnect distinctions, copies, once/order/quotas, registration changes during callbacks, invalid snapshots, independent script ownership, Stop/failure and reload cleanup. Live Minecraft verification remains outstanding. The local debugger does not simulate native event subscriptions.

## Chat-message events

API 64 adds `catfood.on_chat(callback, kind?)`. Kind is `"all"` (default), `"chat"`, `"system"` or `"actionbar"`. It returns a script-owned connection with idempotent `disconnect()`, or nil,error if capture/timer initialization fails. Invalid arguments or more than 32 chat listeners raise Lua errors. Managed Execute is required. Listeners may be registered before connecting to a world.

The callback receives a fresh flat table:

| Field | Meaning |
| --- | --- |
| `text` | Minecraft's getUnformattedText result, including translation/score-component resolution. Literal formatting codes embedded in component text are preserved by the game's own semantics. |
| `formatted_text` | Minecraft's getFormattedText result, including section-sign style codes. |
| `json` | The game-serialized component JSON from the captured packet. This is a string; decode it explicitly if needed. |
| `kind`, `position` | chat/0, system/1 or actionbar/2. |
| `sequence` | Capture sequence number within the shared chat capture session. |
| `time` | Capture timestamp as Unix seconds. |
| `generation` | Connection generation, changing after reconnects. |
| `dropped` | Known cumulative queue/parser/text-limit losses since this chat capture session began, shared by its listeners. Intentionally filtered kinds do not count as losses. |

The backend captures incoming 1.8.9 PLAY chat packets, including integrated singleplayer connections. It does not replay history or observe locally posted mc.local_message text. Other mods/handlers can alter or cancel delivery after the capture point; this is an incoming-packet observer rather than proof that a line was displayed. Callbacks do not cancel, edit or resend messages.

Chat uses its own instance of the existing Java capture bridge, keeping manual packets.capture/poll and packets.on queues independent. All listeners in a run share one private capture, one Netty handler and one 50 ms Lua timer. Up to 16 records are drained per batch; the existing capture queue is bounded to 128 records and 1 MiB, with a 64 KiB serialized body cap. Malformed/truncated payloads, unsupported positions, invalid Unicode/NUL text and failed component conversions are skipped and counted. Game component resolution runs in one client task per nonempty batch, using cached mapping metadata and the game's serializer/localization. Each plain/formatted result is capped at 32768 UTF-16 units, JSON at 65536, and all copied text in a batch at 262144 units.

Listener callbacks run on the Lua scheduler in registration order, with independent event tables. A listener disconnected during delivery is skipped; new subscriptions begin with a subsequent batch. Callbacks share the usual execution budget and cannot yield directly: use task.spawn for yielding work. A callback error fails the run and removes its resources. The final disconnect removes the timer/capture; Stop, failure and runtime reload also close the private bridge. No Lua/native callback runs on a Netty thread. The timer uses one of the existing 32 callback slots; failed timer allocation rolls back capture initialization.

See [chat events example](../../examples/chat-events.lua), stopped with F9 or normal Stop. `npm run chat:test` uses real Netty LocalChannels through all three mappings and a menu/reconnect start. It checks localization dispatch, formatting, Unicode, callback copies/filters/order, packet-API coexistence, malformed/oversized messages, bounded queues/loss counts, quotas, independent runs, subscription changes, Stop/failure/reload and reconnect cleanup. Fixtures use cached Netty and Gson 2.2.4, or CATFOOD_NETTY_JAR/CATFOOD_GSON_JAR overrides; production uses the running game's classes and adds no dependency. The local debugger does not simulate these native game APIs. Live-client scoreboard/chat verification remains outstanding.

## Profiling and memory guard

API 63 exposes native game-script profiling in the existing Problems tab. Each script row shows current Lua allocations, peak Lua allocations, its actual memory guard, total active time and the slowest measured slice. Select a script to inspect its eight slowest callback/task locations, ordered by maximum duration, with sample counts, average/maximum duration and errors. Unchanged source locations are clickable; editing the executed document disables those jumps until it runs again.

A sample is one callback invocation or one task resume. Active time includes Lua execution and synchronous native/game API waits, and excludes task.wait delays between resumes. It is elapsed slice duration, independent of Minecraft CPU/FPS measurements. Profiling uses performance counters around existing dispatch points and captures function locations at registration; it adds no Lua function-call or line hook. Cancelled runs are not counted as callback errors.

Memory is measured through the existing Lua allocator, including runtime/bootstrap allocations. The peak remains available after a script finishes, fails or stops; current Lua allocations then become zero. Native images, packet/network buffers, Java objects and the Minecraft process heap have their own limits and are outside this Lua memory total. The UI keeps the latest run for up to 32 documents and refreshes running measurements about once a second. The native transport retains eight completed snapshots alongside the eight script slots; framing stays bounded below 64 KiB, independently of console output. Timings retain 32 distinct chunk/definition-line/kind groups and aggregate additional locations as Other locations.

Settings > Workspace > Memory guard selects 4, 8, 16, 32 or 64 MiB of Lua memory per new managed game-script run; 8 MiB remains the default. Settings are saved with the workspace. Existing runs retain the budget with which they started, and the profile shows that actual budget. The allocator rejects growth above the selected limit; an unhandled allocation error fails the run and triggers its normal resource cleanup. If Lua handles an allocation error, it can continue inside the same limit. Rejected allocations are reported in profiling. There is no script API for increasing its own budget. Older editors/protocols retain the original 8 MiB default, and older runtimes require reload before applying a different selection.

Start/Stop/output delivery continue if a profile reply is unavailable or malformed. Profiling uses a separate authenticated worker command and does not add markers or source prefixes to script text or output. The memory-setting command validates its numeric preset in both the desktop and payload. The local debugger is separate from this native game-script profiling and memory budget.

`npm run profiling:test` covers live and completed snapshots, exclusion of cooperative waits, timers/tasks/tick/key/mouse/world callbacks, errors, all memory budgets and recovery, independent runs, group overflow, full console output and eight concurrent script slots in disposable mapped JVMs. `profiling.test.mjs` checks binary framing bounds, invalid metrics, maximum-size replies, preference validation, HTML escaping and source-version navigation. `profiling-runtime.test.cjs` verifies that telemetry failures preserve script output/lifecycle and that older runtimes retain their compatible default. The editor smoke test checks the real settings, live/stopped profile rendering and source navigation. These checks do not establish real-client FPS or profiling overhead in Badlion.

## Compression

API 67 implements the Compression section of the GitBook draft as one canonical module. It is available globally as `compression` or through `require("compression")`, including without a Minecraft class loader. The existing `data` module retains its codecs/hashing functions; no parallel crypt namespace or compression aliases are introduced.

| Function | Result |
| --- | --- |
| `compression.compress(data, algorithm)` | Encodes a binary Lua string into one standard frame. Algorithm must be `"lz4"` or `"zstd"`; no default or compression-level options. Returns compressed bytes, or nil,error. |
| `compression.decompress(data, algorithm)` | Decodes exactly one matching frame into a binary Lua string, or nil,error. |

Both preserve embedded NULs, arbitrary bytes and empty strings. Unknown algorithms, invalid arguments, unavailable memory and malformed/unsupported input return nil plus an explanatory error. Normal Stop and runtime execution limits still terminate the script. Compression produces checksummed LZ4 frames (independent 64 KiB blocks, content and block checksums) or checksummed Zstandard frames at level 3. Decompression verifies any checksums present in input; a frame without checksums is accepted and does not provide integrity assurance.

Uncompressed input and decompressed output are limited to 1 MiB. Compressed frames are limited to 1 MiB + 64 KiB (1114112 bytes), allowing incompressible input plus framing. LZ4 block size and Zstandard window size must be at most 1 MiB. Known declared output sizes are checked before output allocation; unknown-size frames decode incrementally into a bounded buffer. Decoding rejects truncated input, format mismatches, required dictionaries, skippable/legacy frames, trailing bytes and concatenated frames. This is a bounded single-frame API rather than an archive extractor.

Codec heap allocations are charged through the same allocator as Lua, including Settings > Workspace > Memory guard and per-script peak/allocation-denial profiling. Scratch buffers also count toward the guard. Temporary codec contexts are released on success, failure and Lua-state cleanup; allocation failures leave the runtime usable. The decoder checks cancellation and a one-second processing deadline between chunks; compression checks before and after its bounded native call. These functions operate only on supplied strings and perform no file or network I/O. A failed or oversized decode returns no partial plaintext. For large batches, use cooperative tasks and yield between operations.

LZ4 1.10.0 and Zstandard 1.5.7 are vendored, pinned and statically linked into the payload; building/running requires no separate codec DLL or download. Their upstream library licenses are retained in source and copied to the packaged app's licenses directory. See [LZ4 frame API](https://github.com/lz4/lz4/blob/v1.10.0/lib/lz4frame.h), [Zstandard API](https://github.com/facebook/zstd/blob/v1.5.7/lib/zstd.h), and `native/payload/third_party/*/UPSTREAM.txt` for source/archive hashes.

See [compression example](../../examples/compression.lua). `npm run compression:test` checks native round trips, both directions of interoperability against test-only Python lz4/zstandard modules, known/unknown content lengths, corrupt/truncated frames, output/window/block limits, malformed arguments, incompressible 1 MiB input, guarded allocation failures, cleanup, Stop and runtime replacement. It runs with and without a Minecraft class loader. Python codec modules are test dependencies only. The local debugger does not simulate native compression.

## Binary data utilities

API 62 adds `data`, also available through `require("data")`. It runs independently of Minecraft, including without an attached game class loader. The local debugger does not load the native data/input bindings. Lua strings carry binary bytes, including NUL; these functions do not interpret them as UTF-8.

| Function | Behavior |
| --- | --- |
| `data.base64_encode(value, url_safe?)` | Canonical padded Base64. Pass true for the URL-safe `-_` alphabet; default is standard `+/`. |
| `data.base64_decode(value, url_safe?)` | Decodes the selected alphabet, rejecting whitespace, mixed alphabets, missing/excess/interior padding and nonzero padding bits. |
| `data.hex_encode(value)` | Lowercase hexadecimal. |
| `data.hex_decode(value)` | Decodes an even number of hex characters, accepting either case. No prefix or separators. |
| `data.url_encode(value)` | Encodes one URI component: only RFC 3986 unreserved bytes survive, spaces become `%20`, and other bytes use uppercase escapes. |
| `data.url_decode(value)` | Decodes percent escapes. Literal plus signs stay plus signs. Invalid/incomplete escapes raise an error. |
| `data.hash(algorithm, value, raw?)` | sha256, sha512, sha1 or md5. Returns lowercase hex, or binary with raw=true. SHA-1 and MD5 are provided for compatibility; use SHA-256/SHA-512 for new integrity checks. |
| `data.hmac(algorithm, key, value, raw?)` | Keyed HMAC sha256/sha512. Returns lowercase hex, or binary with raw=true. |
| `data.random_bytes(count)` | Integer count 0..65536. Returns cryptographically random bytes from Windows. Zero returns an empty string. |

Codec input/decoded data is limited to 1 MiB. Decoders accept the corresponding expanded representation (Base64 up to 1398104 bytes, hex 2 MiB, URL escapes 3 MiB) while limiting the decoded result to 1 MiB. Hash input and HMAC key/data are each limited to 1 MiB. Algorithm names are exact lowercase strings; optional flags must be booleans. Malformed input, invalid types and limit violations raise Lua errors. Hash/HMAC/random provider failures return nil,error. Hash handles and temporary native buffers are released, including when Lua allocation fails; a codec uses at most 3 MiB of temporary native storage. Returned strings still count toward the run's Lua memory quota (8 MiB by default; configurable in API 63), and constructing large intermediate Lua strings can exhaust that quota.

Use the existing json, array, object, text and utf8 APIs for structured data instead of adding another encoding around them. See [data utilities](../../examples/data-utilities.lua). `npm run data:test` compares binary encodings and all hashes/HMACs with Node reference results, tests malformed padding/escapes, Unicode and NUL bytes, randomness and bounds, and repeats without Minecraft classes.

## Owned input

API 62 adds `input`, also available through `require("input")`. It controls Minecraft's currently registered KeyBinding objects, including bindings registered by mods. It does not synthesize OS/LWJGL keyboard/mouse state or Forge input events. Existing mc.key_down/mouse_down and catfood key/mouse callbacks continue to read physical input. Use existing mc.type_gui and mc.click_gui APIs for screens.

| Function | Behavior |
| --- | --- |
| `input.key(key, down)` | Hold/release the active binding for an uppercase LWJGL key name such as W, SPACE or A. Down must be a boolean. Returns true when accepted/released, false if a press is suppressed or this run did not own that release, or nil,error on mapping/operation failures. |
| `input.mouse(button, down)` | Same behavior for Minecraft mouse bindings: 0 left, 1 right, 2 middle; valid indices 0..15. |
| `input.cursor()` | Returns a fresh record of display-pixel x/y, scaled gui_x/gui_y and display width/height plus gui_width/gui_height, or nil,error. Both coordinate systems use a top-left origin. Available at menus and in one-shot Execute. It reads the cursor; it does not move it. |
| `input.release()` | Releases all bindings this run owns; returns the count, or nil,error. Idempotent. |

Holds/releases require managed Execute. A key/button must have a current Minecraft binding; unsupported names or unbound keys return nil,error. At most 16 distinct bindings can be held per run. Repeating an owned hold does not add another key press. A transition from released to held invokes the normal KeyBinding onTick entry point once; Minecraft decides which action it causes. Releasing a binding does not undo a press event already dispatched to Minecraft.

A hold requires a player/world, gameplay focus, an active LWJGL window and no open screen. It ends on window/focus loss, screen opening, player/world changes, rebinding/replacement, Stop, script failure or runtime reload. Releasing restores physical input or another script's hold for the same binding. Scripts cannot release each other's ownership. Holds do not resume automatically when focus returns.

One 100 ms timer keeps the script alive and renews its heartbeat, using one of the existing 32 callback slots. A shared Java watchdog checks on the client thread every 50 ms and releases holds if the heartbeat expires after two seconds, even if the Lua worker is blocked. Stop enqueues cleanup without waiting on a stalled client callback. Client-thread stalls delay actual binding updates until the client thread resumes. The watchdog uses a daemon thread while needed and shuts down after the last owner releases its bindings; it calls no native DLL callbacks.

See [owned input example](../../examples/input-holds.lua). `npm run input:test` checks client-thread delivery, physical-state restoration, independent script ownership, hold/timer quotas, focus/screen/world changes, rebinding, Stop/failure/reload, a stalled binding callback, heartbeat expiry and watchdog cleanup in mapped fixture JVMs, including a menu start. Real-client input still needs a live check.

## Registries and sound

API 61 adds `registry` and `sound`, also available through `require("registry")` and `require("sound")`. These APIs use the running game's registries and normal sound handler; they include registered mod resources and currently loaded resource-pack sound events. They work at menus without a player/world. Lookups and playback operations run on the client thread. The local debugger does not simulate game audio or loaded registries.

| Function | Behavior |
| --- | --- |
| `registry.get(kind, identifier)` | Exact namespaced lookup. Returns a fresh record, nil for an unknown identifier, or nil,error if the registry/mappings are unavailable or invalid. Missing block names never resolve to the default air entry. |
| `registry.list(kind, prefix?, limit?, offset?)` | Returns a fresh dense array and total matching count. Literal prefix defaults to empty; limit 1..256 defaults to 128; zero-based offset 0..65536 defaults to 0. Sorted by registry identifier. Returns nil,error on failure. |
| `sound.play(identifier, volume?, pitch?)` | Plays a registered game sound locally, with no distance attenuation or repeat. Volume 0..1 and pitch 0.5..2, both default to 1. Returns a handle or nil,error. Requires managed Execute. |
| `sound.stop(handle)` | Stops this run's supplied sound. Returns true when stopped, false when already stopped/finished, or nil,error on failure. |
| `sound.is_playing(handle)` | Returns a boolean or nil,error. Includes a 250 ms startup grace because the audio backend can start asynchronously. |

Registry kinds are `"items"`, `"blocks"`, `"sounds"`, `"effects"` and `"enchantments"`. Each record contains `registry_name`; all except sounds also include numeric `id` and the game's unlocalized `name`. Effects and enchantments use their actual namespaced lookup maps, preserving mod identifiers. A record describes a registered type, not an item stack or block state; use existing mc snapshot APIs for durability, metadata, NBT and state properties.

Identifiers must include a namespace (for example `minecraft:diamond` or `some_mod:custom_item`). Input and output text is bounded to 256 UTF-16 units, with valid Unicode and no control characters. Registry queries reject registries larger than 65536 entries and copy at most 256 records per call. Pagination reads current state each time; resource reloads or mod registration between pages can change the results. Mod methods run through their normal virtual dispatch.

Sound handles belong to one script run. At most 32 sounds can remain active and 20 can start per second. Playback respects Minecraft's master/category settings; success does not guarantee audible output when muted or when the audio system is unavailable. Use 1.8.9 event names such as `minecraft:random.click`, or discover the current names through registry.list. This API plays loaded game sound events; it does not load audio files or URLs.

One internal 100 ms timer keeps the run alive until its sounds finish and checks all owned sounds in one client task. It uses one of the existing 32 callback slots. Stop, script failure and runtime reload enqueue cleanup of only that run's sound instances on the client thread. Cleanup cannot finish while the client thread is stalled. A stopped script's queued playback requests cannot start new sounds after it closes. Stopping one run does not stop other scripts' or the game's sounds.

```lua
local entry=registry.get("items","minecraft:diamond")
if entry then print(entry.registry_name,entry.id,entry.name) end
local events,total=registry.list("sounds","minecraft:",16)
assert(events,total)
print("Sound events:",total)
local click=registry.get("sounds","minecraft:random.click")
if click then
    local handle,problem=sound.play(click.registry_name,.5,1)
    assert(handle,problem)
    task.wait(.1)
    sound.stop(handle)
end
```

See [resource sound demo](../../examples/resource-sounds.lua). `npm run resources:test` checks mapped fixture JVMs for all three profiles and a menu start, including modded/late registrations, pagination, validation, quotas, natural completion, Stop/failure/reload cleanup and independent script ownership. Audible playback in a real client still needs a live check.

## Minecraft packets

API 60 adds `packets`, also available through `require("packets")`. It operates on the current Minecraft 1.8.9 **PLAY** connection, including the integrated singleplayer local connection. Handshake, login and server-list traffic are outside this API. It uses the existing mapped runtime and game-loaded Netty classes; no Forge mod is required. Native bindings are not available in the local debugger, and packet operations require managed Execute. `catfood.has("packets.send")` checks the export, independently of connection/mapping availability.

| Call | Result |
| --- | --- |
| `packets.capture(options?)` | Starts one manual capture. Returns a connection with disconnect(), or nil,error. |
| `packets.poll(limit?)` | Drains a manual capture, returning events,cumulative_dropped or nil,error. Limit defaults to 64; integer 1 to 64. |
| `packets.on(callback, options?)` | Adds a capture callback on the Lua scheduler. Returns a connection or nil,error. |
| `packets.filter(options)` | Installs a synchronous cancellation rule; returns a connection or nil,error. Disconnect removes that rule. |
| `packets.send(id, data, timeout?)` | Constructs/decodes a registered serverbound PLAY packet from binary payload bytes, then writes through the game pipeline and active filters. Returns true or nil,error. |
| `packets.status()` | Copied connected,ready,generation,queued,dropped,captured,cancelled and optional error fields, or nil,error. |
| `packets.close()` | Clears this run's observers, rules, queue and handler, and cancels pending send work. Other scripts/mods retain their handlers. The module can be used again afterwards. |

Capture options are `direction="incoming"|"outgoing"|"both"` (default both), optional dense `ids` array of up to 256 selected packet IDs, and `payload` boolean (default false). IDs are integers from 0 to 2147483647. Callback subscriptions combine their selections internally and receive independent copies; each subscription's payload option controls whether its callback gets data. At most 32 callback subscriptions and 256 combined selected IDs are supported per run. A wildcard subscription captures all IDs. Manual capture and callback capture are exclusive modes within a run.

Capture records contain:

| Field | Meaning |
| --- | --- |
| `direction` / `state` | incoming/outgoing and the literal play. |
| `id` | Direction-specific packet ID; absent for an unregistered class. |
| `class_name` | Actual runtime Java class name, which depends on the client mappings. |
| `data` | Optional binary payload, excluding packet-ID VarInt, frame length, compression and encryption. |
| `truncated` | Requested payload could not be fully copied/serialized within supported bounds. Data is omitted in this case. |
| `cancelled` | This run's rules cancelled the packet at its handler. Other mods/scripts may make later decisions. |
| `sequence` / `time` | Per-bridge increasing capture number and Unix timestamp in seconds. |
| `generation` | Connection generation; changes on disconnect/reconnect or leaving/entering PLAY. |

Metadata-only capture avoids serializing packet bodies. Payload capture serializes a newly constructed packet with copied fields, including independent copies of ByteBuf fields, to avoid consuming the live packet's buffer indices. Unknown/uncloneable packets and unsupported/oversized serializers yield metadata with truncated=true. Installed mods' normal codec methods still run. Capture never exposes live Java references.

The queue holds at most 128 records and 1 MiB of accounted data (payload bytes plus a 256-byte metadata allowance per record). Overflow drops the oldest records and increments dropped. Reconnect discards queued records from the old connection. Changing capture subscriptions or selections discards queued/in-flight records from the old selection and counts them as dropped. Callback delivery runs every 50 ms, at most 16 records per batch; a callback failure fails the run and removes its filters. Callbacks cannot yield directly: use task.spawn for packet sends or other yielding work. Use selected IDs and metadata-only capture when full bodies are unnecessary.

Filter options are optional `direction` (same values/default), `id`, and exact `class_name`. All supplied selectors must match; any matching active rule cancels the packet. Empty options match all PLAY packets in both directions. At most 32 rules may coexist per run. Cancellation executes synchronously in the Java handler, releases discarded reference-counted packet buffers and completes cancelled outbound promises with a failure. It does not wait for Lua or edit the original packet in a capture callback. Editing an event table does not alter network traffic. Rules renew through a script-owned timer and fail open if their two-second lease expires.

Sending uses the game's registered packet factory and read method for the supplied ID. The payload must be a binary string of at most 64 KiB and must be consumed exactly; unknown IDs, malformed payloads and trailing bytes fail without intentionally forwarding that packet. Timeout is 0.01 to 5 seconds, default 2. Eight pending sends and 100 submissions per second are allowed per run. Sends require the main managed task or task.spawn. A true result means the Netty write future succeeded, independently of server acceptance or gameplay effects. Sends pass through this run's and other scripts'/mods' filters. This is not an event reinjection or clientbound spoofing API.

Stop, runtime replacement and script failure clear this run's filters and remove its handler. Task cancellation cancels sends owned by that task; filters and observers belong to the run. Already-issued writes or codec work cannot be recalled. Observers and rules automatically rebind to a new current PLAY connection; stale handlers pass traffic through.

```lua
local connection=assert(packets.on(function(packet)
    print(packet.direction,packet.id,packet.class_name,packet.cancelled)
end,{direction="outgoing",ids={0x01}}))

-- Temporarily block outgoing chat packets; removing the rule restores forwarding.
local rule=assert(packets.filter({direction="outgoing",id=0x01}))
rule:disconnect()

-- Explicit send example for a short ASCII chat message (C01, ID 0x01):
-- local message="hello"
-- assert(packets.send(0x01,string.char(#message)..message))
```

See [packet monitor](../../examples/packet-monitor.lua), which logs only the first 20 metadata records and removes its capture with F9. `npm run packets:test` checks real Netty LocalChannels in mapped fixture JVMs for all three profiles and a menu/reconnect start. Its test-only dependency is Netty 4.0.23.Final from the existing Gradle cache, or `CATFOOD_NETTY_JAR` pointing to the matching netty-all jar. The production helper compiles against Java alone and reflects the game's existing Netty classes.

## HTTP and sockets

These runtime-only modules require API 58. Use the managed editor Execute button. Network waits work in the main script or `task.spawn`; synchronous callbacks must spawn a task first. They work at game menus and do not require a player/world. Stop, script failure and runtime replacement close the run's sockets and cancel pending HTTP/DNS work. Cancelling a task also cancels its requests and closes sockets on which it has pending I/O; other tasks sharing that socket then see a closed socket. Prior network transmissions cannot be rolled back.

`require("http")` and `require("socket")` return the same tables as the global `http` and `socket` modules. API 59 adds the fs/config built-in modules API 60 adds packets, API 61 adds registry/sound, and API 62 adds data/input. Other module names, file-based code loading, LuaSocket submodules and LuaSec are unavailable. This is a bounded subset of LuaSocket's interface, not a drop-in installation. The local debugger has no network bindings. `catfood.has("http.request")` and `catfood.has("socket.tcp")` check these exports; `catfood.functions()` retains its list of mc functions.

| HTTP call | Result |
| --- | --- |
| `http.request(options)` | Uses `options.url`, optional `method` (default GET), `headers`, binary-string `body`, and `timeout` in seconds. Returns a response or nil,error. |
| `http.get(url, options?)` | GET through the same request implementation. Options accept headers and timeout. |
| `http.post(url, body, options?)` | POST a binary string through the same implementation. Encode JSON explicitly and supply Content-Type when needed. |

Responses contain `status`, `status_text`, `headers`, binary-string `body`, original `url`, and `ok` (true for 2xx). HTTP error status codes remain responses; transport failures return nil,error. Header keys are lowercase. A single value is a string, while repeated values become JSON-compatible arrays, preserving separate Set-Cookie fields. Gzip/deflate responses are decoded automatically. Redirects are returned as 3xx responses without following; scripts choose whether to make another request and which headers to send. No cookie jar or automatic Windows authentication is used. HTTPS uses the Windows trust store with normal certificate/hostname verification and has no insecure override.

HTTP timeouts default to 10 seconds and accept 0.01 to 60 seconds as a total deadline. URLs accept http/https, valid UTF-8 and at most 8192 UTF-16 units; URL credentials, controls and raw whitespace are rejected. Methods are HTTP tokens of at most 16 bytes. Request headers accept ASCII token names and ASCII values (tab allowed), including dense arrays for repeated values. Framing headers Host, Content-Length, Transfer-Encoding and Connection are transport-managed. Limits: 64 request header lines, 32 KiB of request header text, 128 response header lines, 32768 UTF-16 units of response header text, and 1 MiB per request body or decoded response body. The usual Lua memory/instruction limits still apply to processing responses.

```lua
local http=require("http")
local response,problem=http.get("https://example.com/",{timeout=10})
assert(response,problem)
print(response.status,#response.body)
-- http.post(url,json.encode(data),{headers={["Content-Type"]="application/json"}})
```

| Socket API | Behavior |
| --- | --- |
| `socket.tcp(family?)` / `socket.udp(family?)` | Creates an owned socket, or nil,error. Family is `"inet"` (default IPv4) or `"inet6"`. |
| `socket.select(readers?, writers?, timeout?)` | Waits for readiness. Dense arrays of up to eight socket objects each; timeout defaults to 5 seconds. Returns readable,writable arrays and optional `"timeout"`, or nil,error for a bad/closed socket. Buffered TCP input counts as readable. |
| `tcp:connect(host, port)` | Connects with asynchronous DNS and nonblocking socket I/O. Port 1 to 65535. Returns 1 or nil,error. |
| `tcp:bind(host, port)` | Binds locally, including port 0 for an OS-assigned port. `"*"` selects the wildcard address; use loopback addresses for local-only services. Returns 1 or nil,error. |
| `tcp:listen(backlog?)` / `tcp:accept()` | Listens after bind (backlog defaults to 16, maximum 128), then cooperatively accepts owned client sockets. Returns 1 or nil,error for listen; socket or nil,error for accept. |
| `tcp:send(data, first?, last?)` | Sends up to 1 MiB of binary-string data. Optional positive one-based indices select a range. Returns the last sent index, or nil,error,last sent index on failure. |
| `tcp:receive(pattern?)` | Reads an exact byte count (0 to 1 MiB), `"*l"` (default line, excluding LF/trailing CR), or `"*a"` (until EOF). Returns data or nil,error,partial. Limit 1 MiB per result, including partial data. |
| `tcp:shutdown(direction?)` | Disallows `"send"`, `"receive"`, or `"both"` (default). Returns 1 or nil,error. |
| `udp:setsockname(host, port)` / `udp:setpeername(host, port)` | Binds locally or selects a peer. Binding accepts port 0. Peer selection has no handshake/delivery guarantee. Returns 1 or nil,error. Close and recreate a socket to clear its UDP peer. |
| `udp:send(data)` / `udp:sendto(data, host, port)` | Sends a binary datagram to the selected or explicit peer, with DNS support. Maximum 65507 bytes. Returns byte count or nil,error. |
| `udp:receive(size?)` / `udp:receivefrom(size?)` | Receives one datagram, at most size bytes (default 8192; 1 to 65535). Excess bytes are discarded. Returns data or nil,error; receivefrom adds numeric sender IP and port on success. Empty datagrams remain empty strings. Bind or send first to establish a local endpoint. |
| `s:settimeout(seconds)` / `s:gettimeout()` | Configures/reads the total I/O deadline, default 5 seconds, bounded from 0 to 60. Zero polls without waiting. Settimeout returns 1 or nil,error; gettimeout returns seconds or nil,error. |
| `s:getsockname()` / `s:getpeername()` | Returns numeric IP, port, and `"inet"`/`"inet6"`, or nil,error. |
| `s:close()` | Closes the socket and cancels its pending I/O. Idempotent; returns 1. Unreachable socket objects are also closed by internal collection. |

A run can own eight sockets and eight pending HTTP/DNS operations. Closing asynchronous operations retain quota until native callbacks release their buffers, preventing cancellation from bypassing the allocation limit. TCP read and write can proceed concurrently in separate tasks; competing operations in the same direction return nil,`"operation in progress"`. Socket methods use `"timeout"`, `"closed"` and other bounded error messages. Socket traffic is raw TCP/UDP; use the HTTP module for HTTPS. There are no duplicate sleep/time helpers: use `task.wait` and the existing runtime clock/date functions.

See [HTTP request](../../examples/http-request.lua) and the self-contained [TCP/UDP loopback example](../../examples/socket-loopback.lua). The implementation follows Microsoft's [asynchronous WinHTTP handle lifecycle](https://learn.microsoft.com/en-us/windows/win32/api/winhttp/nf-winhttp-winhttpclosehandle) and [cancellable DNS completion rules](https://learn.microsoft.com/en-us/windows/win32/api/ws2tcpip/nf-ws2tcpip-getaddrinfoexcancel).

## Workspace files and configuration

API 59 storage requires managed Execute from the editor, which supplies a stable document identity. Storage is under the editor user-data directory's `script-data/`: `workspace/` is shared by all scripts, while `configs/<document-id SHA-256>/` is private to that editor document. Editing, renaming or reloading the same document retains its configuration. A new/copied document gets its own settings. SHA-256 preserves case-sensitive document identity on Windows. Files and saved settings survive Stop and runtime replacement. These modules are unavailable in the local debugger and one-shot execution.

`require("fs")` and `require("config")` return their corresponding global tables. There is one filesystem namespace, without duplicate filesystem aliases. File paths are relative; absolute paths, traversal, Windows device names, alternate streams, reparse points and hard-linked files are rejected. Native directory handles protect ancestor paths during operations. Storage uses a local drive, and reports explicit bounded errors without exposing host paths. External file import/export and executable module loading are not part of this API.

| Filesystem call | Result |
| --- | --- |
| `fs.readfile(path)` | Binary string or nil,error. |
| `fs.writefile(path, content)` | Atomically creates/replaces a file from a binary string. True or nil,error. |
| `fs.appendfile(path, content)` | Atomically appends bytes; creates a missing file. True or nil,error. |
| `fs.listfiles(path)` | Sorted immediate entry names, or nil,error. Empty path lists the root. |
| `fs.createfolder(path)` | Creates one folder; its parent must exist. True or nil,error. |
| `fs.isfile(path)` / `fs.isfolder(path)` | Boolean; false when missing, nil,error for invalid/inaccessible paths. |
| `fs.delfile(path)` / `fs.delfolder(path)` | Deletes a file or empty folder. True or nil,error. Folder deletion is non-recursive. |
| `fs.rename(path, newPath)` | Renames a file/folder without replacing a destination. True or nil,error. |
| `fs.copyfile(source, destination)` | Copies a file without replacing a destination. True or nil,error. |
| `fs.stat(path)` | `{type="file"|"folder",created,modified,size?}` or nil,error. Times are Unix seconds; size is file bytes. |

Limits: 1 MiB per file, 32 MiB total and 512 entries per workspace/config directory tree, eight relative path components, 128 UTF-16 units per component and 1024 per relative path. Windows path/permission restrictions also apply. Empty paths are accepted only for root listing, root stat and isfolder. Parents are not created implicitly by file operations. Writes use flushed same-directory temporary files followed by replacement, preserving the old file on failure. Data operations are serialized across Catfood runtimes with a nonblocking storage mutex; busy operations return an error. Shared storage uses last successful writer semantics. A write that completed before Stop is persistent.

| Configuration call | Result |
| --- | --- |
| `config.get(key, default?)` | Deep-copied saved-in-memory value, or default when absent. |
| `config.set(key, value)` | Validates/copies a JSON-compatible value into memory; true on success. |
| `config.has(key)` | Key presence, including false/json.null. |
| `config.remove(key)` | Removes a key in memory; returns whether it existed. |
| `config.keys()` | Sorted key names. |
| `config.save()` / `config.load()` | Saves or reloads the active profile; true or nil,error. Missing files load empty settings; malformed files leave current settings intact. |
| `config.reset()` | Clears in-memory values. Call save to persist the change. |
| `config.useProfile(name)` | Loads a profile, or initializes an empty one. True or nil,error. Unsaved changes prevent switching; save or load first. |
| `config.currentProfile()` | Active profile name, initially "default". |
| `config.listProfiles()` | Sorted default plus saved profile names, or nil,error. |

Call config.load explicitly at script startup. Keys contain 1 to 128 valid UTF-8 bytes. Values must be JSON-compatible; nil uses remove instead. Profiles contain 1 to 64 ASCII letters/digits/underscores/hyphens, are canonicalized to lowercase and also obey Windows filename restrictions. Each profile is a JSON object of at most 64 KiB, stored as `<profile>.json` in the private config directory. Get/set isolate nested tables from caller mutation. Large JSON processing yields cooperatively; use the main task or task.spawn for bulk config work from callbacks. Conflicting mutations during serialization/load/save return nil,error so an older operation cannot overwrite newer state; callers may retry. Failed validation/load/save preserves the relevant prior state; changes are persisted only by save. Configuration is ordinary local JSON storage, suitable for preferences rather than secrets.

See [workspace files](../../examples/workspace-files.lua) and [persistent HUD](../../examples/persistent-hud.lua).

## Richer drawing

API 59 extends mc.draw while retaining its existing line/box/text commands, 128-command frame limit, raw display-pixel coordinates, foreground/minimize guards and 300 ms freshness timeout. Refresh frames with a timer; Stop, failure and runtime replacement clean up the overlay. Mob ESP keeps its existing rendering path. New custom frames use premultiplied per-pixel alpha, so black is visible and command opacity blends over the game.

All commands accept `color="#RRGGBB"` and `opacity` from 0 to 1 (default 1). Drawing order follows array order. Outlines accept integer stroke `width` from 1 to 8. Coordinates remain integers from -32768 to 32768. Shape names below are exact API identifiers.

| Type | Geometry/properties |
| --- | --- |
| `line` | x,y,x2,y2. |
| `box` | x,y,x2,y2; positive bounds, optional filled boolean. |
| `text` | x,y,text; optional size 8 to 128 display pixels, align left/center/right. Omitted size uses the system GUI font. Single line, valid UTF-8, at most 256 UTF-16 units. |
| `circle` | Center x,y; radius 1 to 32768; optional filled. |
| `rounded_rect` | x,y,x2,y2; positive bounds; integer radius defaults to 8 or half the smaller dimension, whichever is less. Radius must fit the bounds; optional filled. |
| `progress` | x,y,x2,y2; normalized value 0 to 1 (default 0); optional background hex color, default #282828. |
| `polygon` | Dense points array of 3 to 32 absolute `{x,y}` records; optional filled. |
| `arc` | Center x,y, radius; start and sweep angles -360 to 360 degrees, defaults 0 and 360. Zero starts on the right; positive sweep is clockwise. Outline only. |
| `image` | x,y,x2,y2 and image handle from mc.load_image. Positive bounds, nearest-neighbor scaling and optional opacity. |

| Helper | Result |
| --- | --- |
| `mc.measure_text(text, size?)` | Width,height in display pixels using the same system font selection. Single line, at most 256 UTF-16 units. Available without a world. |
| `mc.truncate_text(text, width, size?)` | Fits one line, adding an ellipsis when shortened. Empty string when the ellipsis cannot fit. |
| `mc.wrap_text(text, width, size?)` | Character-wraps up to 256 Unicode characters, preserving LF breaks. A single glyph wider than the requested width occupies its own line. |
| `mc.item_icon(slot, options?)` | Captures an inventory/armor/container stack with the game renderer; returns an owned image for existing image drawing. See [game item icons](#game-item-icons). API 77. |
| `mc.load_image(bytes)` | Managed-only PNG/JPEG/BMP decoding. Returns an owned image or nil,error. Image has readonly width,height and idempotent close(). |

Text helper widths are integers 0 to 32768. Image limits: 1 MiB encoded input, 2048 per dimension, one megapixel decoded, and eight live images per run. Decoding reads supplied bytes without opening files or URLs; combine fs.readfile or http.get with load_image explicitly. An image retained by a submitted frame still consumes quota after its Lua handle closes. Clear/replace the frame to release that reference. Closed handles cannot be submitted again. Images are released on collection and run teardown. The system font remains the default. API 77 adds game-rendered item icons through the same image command, and API 78 adds Minecraft font options to text and text helpers (see below). Drawing object aliases, gradients and GUI-scaled coordinates are not included.

```lua
assert(config.load())
config.set("opacity",0.8)
assert(config.save())
mc.draw({{type="rounded_rect",x=20,y=20,x2=220,y2=80,radius=12,
          filled=true,color="#151922",opacity=config.get("opacity")},
         {type="text",x=36,y=36,text="Saved settings",size=20,color="#FFFFFF"}})
```

For a persistent frame and profile controls, see [persistent HUD](../../examples/persistent-hud.lua). Fullscreen compatibility and focus behavior remain described under [Mob ESP overlay](#mob-esp-overlay).

## Persistent scripts and unload

Execute uses a managed run from API 5 onward. Up to eight runs can coexist, each with its own Lua state and 8 MiB allocation quota. Each run can own up to 32 callbacks plus 32 scheduled tasks, including its main task. Plain scripts finish immediately; pending callbacks and tasks retain the state until finished, failed, or stopped. Editing or closing a tab does not change the code already running.

- `catfood.on_tick(fn)` registers `fn(tick)` for observed changes to the local player's tick counter. Calls pause when no player exists. The worker observes tick changes rather than installing a game-loop hook; busy scripts may miss intermediate ticks, and callbacks do not catch up in a burst.
- `catfood.on_key(key, fn)` registers `fn()` for observed key press edges. Names are uppercase LWJGL names, such as `F6` and `A`. Input comes from Minecraft's keyboard state. Use `mc.key_down(key)` to poll held keys from a timer; it applies the same focus and screen guards. Key callbacks require game focus and no open game screen, so chat typing does not trigger them. A key already held when focus or registration begins waits for a release and another press.
- `catfood.on_mouse(button, fn)` registers `fn()` for observed mouse press edges, with the same focus, screen, disconnect and Stop behavior as key callbacks. Buttons range from 0 to 15: 0 left, 1 right, 2 middle. A button held during registration or focus recovery waits for release and another press. Mouse and keyboard listeners share the 32-callback limit. Requires API 26.
- `catfood.after(seconds, fn)` registers `fn()` once after a delay of 0 to 86400 seconds. A zero delay runs on a later scheduler pass, after the current callback or initial code returns.
- `catfood.every(seconds, fn)` registers `fn()` repeatedly. The interval must be 0.01 to 86400 seconds, measured from the end of one call to the earliest next call. Slow callbacks do not accumulate missed timer calls.
- `catfood.on_world_join(fn)` registers `fn()` for an observed player world appearing or changing. A new subscription also receives the current world once, if one is already present.
- `catfood.on_world_leave(fn)` registers `fn()` for an observed player world disappearing or being replaced. A direct replacement delivers leave callbacks before join callbacks, regardless of registration order. A player respawn in the same world does not emit either event. No leave is emitted simply for registering at a menu.
- All six functions return a connection with `connection.disconnect()`. Disconnect is idempotent. Connections are owned by the run even if the script loses its connection table or replaces its `disconnect` field.

World subscriptions require API 9 and follow the identity of the local player's world object. They use polling, so transitions that occur entirely between observations can be missed. Callbacks take no arguments; reads inside them see the current game state, which may already be the replacement world in a leave callback. The observer uses a weak JNI reference rather than keeping an old world alive. Stop and runtime reload remove subscriptions without synthesizing a leave event. World callbacks share the 32-callback limit and synchronous execution/error behavior with other subscriptions. [World lifecycle example](../../examples/world-lifecycle.lua) starts a task on join and cancels it on leave.

Timers require API 6, use a monotonic clock, and continue at menus and without game focus. The Lua worker dispatches callbacks serially; a busy worker can delay a timer. Timers share the 32-callback limit, error/budget handling, and Stop cleanup with tick/key callbacks. A one-shot timer releases its registration when it fires. A run unloads when its final callback finishes or disconnects. [Timer example](../../examples/timers.lua) demonstrates one-shot and repeating timers.

**Stop** cancels the active document's run. **Stop all scripts** also cancels runs in closed tabs. Cancellation travels over an independent authenticated pipe and is checked by Lua instruction hooks and managed game-call waits. A callback/task error, memory exhaustion, or budget violation unloads the affected run. Each callback and each task execution between waits has a 200,000-instruction / approximately one-second budget. Sleeping time does not consume that budget. Closing Catfood requests cancellation; ten seconds without executor contact retires remaining runs. A new executor also cancels orphaned runs before starting new code.

Unloading releases callback registrations, coroutines, globals, JNI references, and the Lua state. Script-defined finalizers are unavailable (`newproxy` is removed), so state destruction does not rely on user cleanup code. Pending game tasks are cancelled when possible; earlier game changes are retained. Arbitrary C/library or Java calls that never return cannot be safely force-killed inside Minecraft. A hard isolation boundary for those cases would require moving Lua into a separate worker process. The UI shows Stopping until the runtime confirms completion.

```lua
local n = 0
local connection
connection = catfood.on_tick(function(tick)
    n = n + 1
    print(n, tick)
    if n == 5 then connection.disconnect() end
end)
```

The compatibility `runtime.execute` request remains a fresh one-shot run; callback registration and task scheduling require a managed Execute. [Persistent status](../../examples/persistent-status.lua) demonstrates a long-running tick/key script.

## Cooperative tasks

API 7 adds `task.spawn(fn, ...)` and `task.wait(seconds?)`. The main script is also a scheduled task, so top-level waits work. A spawned function shares its run's globals and allocation quota, receives the supplied arguments (including nil arguments), and runs after the current code yields or returns. `task.spawn` returns a thread for inspection with `coroutine.status`; executor-owned threads cannot be manually resumed with `coroutine.resume`.

`task.wait` accepts 0 to 86400 seconds and returns the actual elapsed seconds. An omitted or zero delay yields until a later scheduler pass. Waits use a monotonic clock and work at menus. Other scripts, timers, and runnable tasks continue while a task sleeps. Wake times are approximate because all Lua work uses the same worker. Protected calls (`pcall` and `xpcall`) can span waits; non-yieldable C calls cannot. Raw `coroutine.yield` is unsupported in scheduled tasks; use `task.wait`.

Tick, key, timer, and world callbacks stay synchronous. To wait from a callback, queue a function with `task.spawn` inside it. A task error unloads the entire owning run and its callbacks/tasks. Stop discards suspended tasks without resuming their code or requiring a user cleanup function; prior game changes remain. The run closes automatically once its main task, spawned tasks, and callbacks are all finished. [Task example](../../examples/tasks.lua) runs a main task alongside a background task.

API 9 adds `task.cancel(thread)`. It cancels a main or spawned task owned by the current run, returning true if the task was pending and false if it already finished or was cancelled. Other tasks and the run's callbacks continue. Cancelling the current task ends it immediately without returning to its next statement, including through a yieldable `pcall`. Cancelling a running parent from a nested manual coroutine, or cancelling oneself across a non-yieldable C call, is rejected before changing its state. Manual coroutines created with `coroutine.create` are not executor tasks and cannot be cancelled through this API.

Cancelled executor threads cannot be revived with `coroutine.resume`. LuaJIT 5.1 has no coroutine-close operation: a cancelled thread can still report suspended, and retaining that thread in Lua retains its captured values until it is collected or the run unloads. Cancellation unschedules the thread rather than rolling back prior game changes or removing callbacks it registered. The runtime tracks ownership with weak keys, so the tracking table does not keep completed or cancelled threads alive.

API 10 adds `task.delay(seconds, fn, ...)`. It queues a task after 0 to 86400 seconds and returns its thread immediately. Arguments, including nil values, are passed to the delayed function. A zero delay queues work for a later scheduler pass rather than running it inline. The task can call `task.wait`, cancel itself, or be cancelled before its deadline with `task.cancel`. It shares the 32-task limit with the main task and `task.spawn`. Delays use the same monotonic clock and approximate wake times as waits, and sleeping before the first call does not consume the task's execution budget. Stop, runtime replacement, and run failure remove pending delayed work. `catfood.after` remains a synchronous callback with a disconnectable connection; `task.delay` returns a task thread whose function can yield. [Delayed tasks example](../../examples/delayed-tasks.lua) demonstrates both cancellation and waiting inside delayed work.

## Runtime and standard libraries

Java failures report the deepest cause reached within eight links, preserving bounded UTF-8 messages and Lua tracebacks. Cyclic causes and failing cause accessors remain bounded and do not prevent later scripts from running.

The loaded runtime exposes `catfood.version` (`0.78.0`) and `catfood.api_version` (`78`). `catfood.functions()` lists the current `mc` function names, and `catfood.has("mc.inventory")` checks for an exported function; API 58 recognizes http/socket module functions, API 59 adds fs/config capability checks, API 60 adds packets module functions, API 61 adds registry/sound module functions, API 62 adds data/input, API 67 adds compression, and API 68 adds events. A capability check does not prove that the current client's mappings resolve successfully.

The desktop app queries these capabilities on attach and startup. It reports an older loaded DLL rather than assuming every new API is present. API 8+ supports the footer's **Reload game runtime** refresh button. Runtimes older than API 8 need one Minecraft restart and attachment to gain this capability; reopening only the desktop app cannot upgrade them.

## Runtime replacement

Reload stops every script in the connected runtime, authenticates an independent retirement request, and waits for both the Lua/JNI worker and control thread to exit before mapping a replacement. Script Lua states, callback/task registrations, JNI global references, and worker TLS blocks are released. The Lua worker detaches from the JVM. A successful reload rotates the session key, persists it, verifies the replacement's capabilities, and reports the old document runs as stopped. New Execute/Attach/Reload requests are blocked during the transition; closing Catfood waits for its in-progress reload to finish.

This retires the running instance rather than physically unmapping its image. The retired DLL allocation, unwind registration, TLS slot, and loader-owned import references remain until Minecraft exits. This avoids freeing code or loader resources whose complete ownership has not been established. The desktop allows eight successful reloads per saved game session, then asks for a Minecraft restart to reclaim the retained resources. Reload passed live OneClient verification and fixture tests on OneClient, named, Lunar-style, and menu profiles. Runtimes older than API 8 cannot be upgraded with this handshake.

If a native/Java call prevents the worker from exiting, replacement is refused. Retirement may finish later when that call returns, so a failed reload does not imply the old runtime is usable. A confirmed retirement marks old runs stopped even if mapping or verification then fails; an unconfirmed retirement retains their status for subsequent polling. Reattachment can recover a retired connection once its old pipes are gone. Reload does not roll back earlier game effects.

Available libraries: Lua base functions, `coroutine`, `string`, `table`, `math`, LuaJIT `bit`, bundled `utf8` helpers, and the restricted `os.clock`, `os.time`, `os.date`, `os.difftime` functions. `io`, `package`, `require`, `ffi`, `jit`, `debug`, `loadfile`, `dofile`, and OS process/file/environment functions are unavailable. `load` and `loadstring` accept source text only, including when called with a reader or a custom environment.

Each run has an 8 MiB Lua allocation quota, an instruction/time guard, and a 64 KiB output cap. Truncated output is marked. Initialization and execution run through protected Lua calls, and errors include stack traces. Execution-limit errors propagate through protected calls and coroutine resumes. These guards are not a promise that arbitrary long-running native library calls can be preempted immediately.

`mc.chat`, `mc.local_message`, and `mc.select_slot` use a bundled Java task on Minecraft's scheduling queue. They reject a changed player before running the action. After about one second without completion, they report failure and attempt to cancel the queued task; if a task has already started, a timeout does not prove the action was undone. A successful slot change reports the local index, not server acknowledgement. Automated action tests use disposable Java fixtures.

Block and ray queries use the client thread too, checking both player and world identity before executing. `mc.block` checks `isBlockLoaded(position, false)` before reading state, so an empty placeholder chunk returns `nil`. Ray tracing uses current eye position and look direction (`partialTicks = 1`). Queries have the same one-second wait and cancellation attempt as actions. Available Java exception details are appended to failures; diagnostic text is bounded and remains valid UTF-8 when truncated.

The unloaded-chunk choice was checked with the installed JDK's `javap` against vanilla 1.8.9 JAR SHA-256 `14f0d96d1a56fb4f5c3b2233d00699525893fe5ce3dcf181e7de59120595d298`. Static observations: `adm.e(cj)` passes `true` to `adm.a(cj, boolean)`, the client provider `bcz.a(int, int)` returns true, and the world checks chunk emptiness only when the boolean is false. This establishes the vanilla bytecode behavior; loaded and unloaded queries also passed in live OneClient and Lunar. Fixtures reproduce the permissive overload to guard against regression.

## Mob ESP overlay

[Mob ESP example](../../examples/mob-esp.lua) refreshes cyan screen-space boxes and distance labels every 0.05 seconds. **F6** toggles its drawing and **Stop** removes its owned overlay. Other scripts' overlays are independent. Script errors and runtime retirement also destroy the corresponding windows and join their rendering threads.

This requires Windows and windowed or borderless Minecraft with a standard LWJGL/GLFW game window. Exclusive fullscreen is unsupported. The renderer reuses its bitmap and repaints on new frame data or geometry changes. The transparent overlay accepts no input, hides when Minecraft loses foreground focus or is minimized, and hides frames older than 300 milliseconds. The game client area must match the captured projection viewport; mismatches during resizing are hidden until a matching frame arrives.

Queries run on the Minecraft client thread and check player/world identity before reading. They use captured camera modelview/projection matrices and loaded living-mob bounding boxes, excluding players, armor stands, and dropped items. Boxes do not use world depth testing, so loaded mobs behind blocks can be highlighted. Offscreen, behind-camera, dead, and out-of-radius mobs are skipped. Each update examines at most 16,384 loaded entries and returns at most 128 projected mobs. Calling the function once does not keep it updated: refresh with a script-owned timer. No-player/world updates clear the display and return zero.

The count reports projected mobs even if the game window is not currently visible. The same one-second scheduling timeout and cancellation rules as other client-thread queries apply. `npm run esp:test` checks projection clipping, rendered pixels, click-through window styles, and repeated overlay cleanup. Native fixture scenarios cover the three mapping profiles, radius limits, missing player/world, timed-out or changed-context queries, multiple script owners, Stop, and retirement. Live-game camera alignment has not yet been verified.

## UTF-8 helpers

The bundled `utf8` module uses byte positions (except `utf8.sub`, which uses code-point positions), including negative positions counted from the end. Encoding and decoding accept Unicode scalar values only: surrogates, overlong encodings, truncated sequences, and values above U+10FFFF are rejected. Text arguments must be strings and index/count arguments must be finite integers.

- `utf8.char(...)` encodes code points as a string.
- `utf8.len(text, first?, last?)` counts characters whose first byte lies in the range (default: the whole string). For invalid UTF-8, it returns `nil, invalid_byte_position`.
- `utf8.codepoint(text, first?, last?)` returns code points whose first byte lies in the range. The default range contains the first byte only. Invalid UTF-8 raises an error.
- `utf8.codes(text)` iterates over `byte_position, codepoint` pairs and raises on invalid input.
- `utf8.offset(text, count, position?)` finds a character's byte position or returns `nil` outside the string. Count zero finds the containing character's start. This function assumes valid UTF-8 and does not validate the entire input.
- `utf8.charpattern` matches one character in valid UTF-8 text using LuaJIT patterns, including NUL.
- `utf8.valid(value)` returns `true, nil` for valid UTF-8 or `false, invalid_byte_position` otherwise.
- `utf8.sub(value, first?, last?)` returns a substring by inclusive **code-point indices** (not byte indices), with negative indices counted from the end.
- `utf8.chars(value)` returns an array of one-code-point UTF-8 strings.
- `utf8.reverse(value)` reverses code points without splitting UTF-8 sequences; it does not preserve multi-code-point grapheme clusters.
- `utf8.pad_left(value, width, fill?)`, `utf8.pad_right(value, width, fill?)`, and `utf8.center(value, width, fill?)` pad by code points using one valid Unicode scalar value as fill (default space).
- `utf8.truncate(value, width, suffix?)` clips to a maximum code-point width, using an ellipsis by default when clipping is necessary. The suffix counts toward the width and may itself be clipped. Widths are 0–1,048,576; these helpers are not visual-width or grapheme-aware.

```lua
local name = mc.player_name()
if name then print("Characters:", utf8.len(name), "Bytes:", #name) end
```

Game string reads copy UTF-16 to UTF-8 in bounded chunks, preserving split surrogate pairs and embedded NUL. Malformed names raise an error; large names remain subject to the Lua allocation quota.

## Text helpers

These pure Lua helpers operate on strings and require no game state.

- `text.trim(value)` removes leading and trailing Lua whitespace.
- `text.starts_with(value, prefix)` / `text.ends_with(value, suffix)` test literal prefixes and suffixes, including empty ones.
- `text.remove_prefix(value, prefix)` / `text.remove_suffix(value, suffix)` remove one matching literal prefix or suffix, if present.
- `text.split(value, separator)` splits on a non-empty literal separator (not a Lua pattern). Empty fields, including trailing fields, are preserved.
- `text.contains(value, needle)` checks for a literal substring (an empty needle matches).
- `text.replace(value, needle, replacement)` replaces every non-overlapping literal occurrence; both needle and replacement are literal, and the needle must be nonempty.
- `text.count(value, needle)` counts non-overlapping literal occurrences of a nonempty substring.
- `text.lines(value)` splits LF, CRLF and CR endings, preserving empty lines.
- `text.is_blank(value)` checks for empty or whitespace-only strings.
- `text.indent(value, prefix?)` prefixes nonempty lines (four spaces by default); `text.dedent(value)` removes common leading spaces/tabs from nonblank lines. Both normalize line endings to LF, and dedent clears whitespace-only lines.
- `text.pad_left(value, width, fill?)`, `text.pad_right(value, width, fill?)`, and `text.center(value, width, fill?)` pad to a minimum byte width using a single-byte fill (default space). Width must be 0–1,048,576. Odd center padding puts the extra byte on the right.

All arguments must be strings. For example, `text.split("a,,b", ",")` returns `{"a", "", "b"}`.

## Array helpers

- `array.map(values, callback)` returns each `callback(value, index)` result in a new array. Returning `nil` raises an error; `false` is valid.
- `array.filter(values, callback)` returns values whose `callback(value, index)` result is truthy, in their original order.
- `array.reduce(values, callback, initial)` combines values with `callback(accumulator, value, index)` and returns the final accumulator, or `initial` for an empty array.
- `array.find(values, callback)` returns the first matching value and index, or `nil, nil`.
- `array.index_of(values, target)` returns the first matching index (raw equality), or `nil`.
- `array.reverse(values)` returns a reversed copy.
- `array.unique(values)` removes duplicates in first-occurrence order using raw equality. NaN values remain distinct.
- `array.concat(left, right)` combines two arrays into a new one.
- `array.sorted(values, compare?)` returns a sorted copy; the optional comparator follows `table.sort` semantics.
- `array.slice(values, first?, last?)` returns an inclusive slice. Negative indices count from the end; bounds are clipped to the array.
- `array.partition(values, callback)` returns passing and failing arrays in the original order.
- `array.group_by(values, callback)` creates an object of arrays keyed by string results from `callback(value, index)`.
- `array.zip(left, right)` pairs corresponding elements; input lengths must match.
- `array.flatten(values)` flattens one level of nested arrays.
- `array.flat_map(values, callback)` maps each element to a dense array and concatenates the resulting arrays.
- `array.enumerate(values)` returns `{index, value}` records using one-based indices.
- `array.range(first, last, step?)` produces an inclusive integer sequence (positive or negative step, default 1). `array.repeat_value(value, count)` repeats a nonnil value. Both limit output to 65,536 entries; table values are shared references.
- `array.any(values, callback)` / `array.all(values, callback)` test predicates, short-circuiting on a decisive result. The empty result is false for any and true for all.
- `array.chunk(values, size)` splits an array into consecutive groups containing at most `size` elements.
- `array.contains(values, target)` tests for a raw-equality match.
- `array.union(left, right)`, `array.intersection(left, right)`, `array.difference(left, right)` and `array.symmetric_difference(left, right)` perform set-style operations on arrays, returning distinct values in first-occurrence order. Tables compare by identity; NaN values never match each other.

Inputs must be dense tables with consecutive integer keys starting at 1 and no other keys. Callbacks must not modify the input array during traversal. The helpers do not modify their inputs.

```lua
local words = array.map(text.split(" red, green, blue ", ","), text.trim)
print(table.concat(words, ", "))
```

## Object helpers

These functions operate on string-keyed tables rather than arrays. Lists are returned in sorted key order and serialize as JSON arrays, including when empty.

- `object.keys(value)` returns the keys.
- `object.values(value)` returns the corresponding values, retaining `false` and `json.null`.
- `object.entries(value)` returns `{key, value}` tables.
- `object.merge(left, right)` returns a shallow merged object, with values from `right` winning on matching keys. Neither input is modified; nested values are shared, not deep-copied.
- `object.pick(value, keys)` keeps only the supplied existing keys; `object.omit(value, keys)` excludes them.
- `object.map_values(value, callback)` maps each `callback(value, key)` result into a new object, rejecting nil results.
- `object.filter(value, callback)` retains fields for which `callback(value, key)` is truthy.
- `object.count(value)` returns the number of raw keys; `object.has(value, key)` tests for an existing field, including `false`.
- `object.get(value, key, default?)` returns the field value or the default only when the key is absent.
- `object.rename_keys(value, mapping)` makes a copy with specified keys renamed; colliding destinations raise an error.
- `object.invert(value)` swaps keys and values, requiring unique string values.

Numeric or mixed keys, explicit JSON arrays, and `json.null` are invalid object arguments. Metatable-provided fields are not included.

## Numeric helpers

- `number.clamp(value, min, max)` limits a value to the inclusive range; reversed bounds are invalid.
- `number.round(value, decimals?)` rounds to 0–15 decimal places (default 0) with ties away from zero, subject to floating-point precision.
- `number.lerp(start, finish, alpha)` interpolates between values; alpha outside 0–1 extrapolates.
- `number.sign(value)` returns -1, 0, or 1.
- `number.remap(value, inMin, inMax, outMin, outMax)` maps between ranges without clamping. Reversed ranges work; equal input endpoints are invalid.
- `number.is_finite(value)` reports whether the argument is a finite number, including for non-numeric values.
- `number.is_integer(value)` checks for an integer within the exact safe range (`±(2^53-1)`).
- `number.gcd(a, b)` / `number.lcm(a, b)` return nonnegative greatest common divisor and least common multiple for exact integers. Non-representable LCM results raise an error.
- `number.divmod(a, b)` returns the floor-division quotient and remainder (remainder has the divisor's sign unless zero). The divisor must be nonzero.
- `number.wrap(value, min, max)` wraps into `[min,max)`; the range span and intermediate offset must be finite.
- `number.snap(value, step, origin?)` rounds to the closest positive step from the optional origin (default zero).
- `number.approx_equal(a, b, tolerance?)` compares numbers using an absolute tolerance (default `1e-9`).
- `number.smoothstep(min, max, value)` computes clamped cubic interpolation from 0 to 1.

Numeric arguments must be finite numbers; non-finite results raise an error.

## Grid helpers

Grids are rectangular arrays of rows; cells use one-based `rows[y][x]` indexing. They contain at most 65,536 cells. Transformations produce new grids without changing the input, and empty results serialize as JSON arrays.

- `grid.size(rows)` returns `width`, `height`, and `cells`.
- `grid.new(width, height, fill?)` creates a grid filled with the supplied value (default zero). Table-valued fills are shared references.
- `grid.map(rows, callback)` returns `callback(value, x, y)` results, rejecting nil results.
- `grid.rotate(rows, turns?)` rotates a copy clockwise in quarter-turns (default one); negative turns rotate the other way.
- `grid.transpose(rows)` swaps rows and columns.
- `grid.flip(rows, axis)` mirrors along `"x"` (columns) or `"y"` (rows).
- `grid.count(rows, target)` counts matches using raw equality.
- `grid.crop(rows, x, y, width, height)` extracts a rectangular subgrid, at one-based coordinates, entirely inside the source.
- `grid.overlay(base, patch, x, y, transparent?)` returns a copy with a patch overlaid. A supplied transparent value is skipped using raw equality; the patch must fit inside the base.
- `grid.from_text(value)` parses a rectangular UTF-8 text layout into code-point cells, ignoring one optional final line break. Ragged or empty interior rows are rejected.
- `grid.to_text(rows, separator?)` joins string cells (default empty separator), then joins rows with LF. Newlines in cells and the separator are rejected.
- `grid.bounds(rows, empty)` finds the smallest rectangle around cells not equal to the supplied empty value (`nil` if all empty); `grid.trim(rows, empty)` returns that cropped grid.
- `grid.flood_fill(rows, x, y, replacement)` replaces the connected region of equal cells in a copy, beginning at one-based coordinates; adjacency is four-directional, not diagonal.
- `grid.region_sizes(rows, target)` returns the sizes of matching four-neighbor connected areas in descending order.
- `grid.replace(rows, target, replacement)` replaces all raw-equality matches in a copy.
- `grid.resize(rows, width, height, fill?)` crops or pads a copy anchored at its top-left corner (fill defaults to zero).
- `grid.tile(rows, repeatX, repeatY)` repeats the layout horizontally and vertically. Repeat counts must be positive integers, and the result must fit the grid cell limit.

These utilities operate on caller-supplied layouts and do not read or place Minecraft blocks.

## Duration helpers

- `duration.parts(seconds)` converts nonnegative seconds into `days`, `hours`, `minutes`, `seconds`, and `milliseconds` (rounded to the nearest millisecond).
- `duration.from_parts(days, hours, minutes, seconds, milliseconds?)` combines normalized components: hours 0–23, minutes/seconds 0–59, milliseconds 0–999.
- `duration.format(seconds, includeMilliseconds?)` formats `HH:MM:SS` with total hours; pass `true` for `.mmm`.
- `duration.parse(value)` accepts `M:SS` or `H:MM:SS`, optionally with one to three fractional second digits. Surrounding whitespace is ignored.

These are duration calculations, not real or in-game clocks. Durations must fit the exact integer millisecond range of Lua numbers.

## Formatting helpers

- `fmt.number(value, decimals?)` formats a finite number with comma-grouped thousands and 0–15 fixed decimal places (default zero).
- `fmt.percent(value, decimals?)` formats a ratio as a percentage (default one decimal place).
- `fmt.bytes(value, binary?, decimals?)` formats nonnegative byte counts with binary units (`KiB`, `MiB`, etc.) by default. Pass `false` for SI units (`kB`, `MB`, etc.). Defaults to zero decimals for bytes and one for larger units.

These functions only format supplied values; they do not measure system memory or file sizes.

## Statistics helpers

All inputs are dense arrays of finite numbers. Arithmetic follows Lua's floating-point precision; non-finite intermediate results raise errors. Input arrays are not modified.

- `stats.summary(values)` returns `count`, `sum`, `min`, `max`, and `mean`. Empty arrays have zero count and sum; the other fields are absent.
- `stats.sum(values)` returns the sum (zero for an empty list).
- `stats.mean(values)` returns the arithmetic mean.
- `stats.median(values)` returns the median without changing the input order.
- `stats.percentile(values, percent)` returns an interpolated percentile in the inclusive range 0–100.
- `stats.variance(values)` and `stats.stddev(values)` return population variance and standard deviation.
- `stats.cumulative_sum(values)` returns an array of running totals.
- `stats.moving_average(values, window)` returns the mean of every complete consecutive window; a window larger than the array yields an empty result.
- `stats.histogram(values, width, origin?)` returns sorted nonempty `{min,max,count}` bins. Intervals are half-open `[min,max)`, width must be positive, and origin defaults to zero.
- `stats.weighted_mean(values, weights)` uses equally sized arrays and nonnegative weights. Returns `nil` for a zero total weight.
- `stats.covariance(left, right)` returns population covariance for equally sized arrays, or `nil` if empty.
- `stats.correlation(left, right)` returns Pearson correlation, or `nil` if empty or either series has zero variance.
- `stats.normalize(values)` scales a list to `[0,1]`; constant lists map to zeroes.

The mean, median, percentile, variance and standard deviation return `nil` for empty arrays.

## CSV and TSV helpers

- `csv.decode(value, delimiter?)` parses delimited text into arrays of string fields, including quoted delimiters, doubled quotes, embedded newlines, and trailing empty fields. LF, CRLF, and CR record endings are supported.
- `csv.encode(rows, delimiter?)` encodes dense arrays of nonempty rows containing strings, finite numbers, or booleans. It quotes fields when needed and separates rows with CRLF.
- `csv.to_objects(rows)` interprets the first string row as unique nonempty column names, returning string-valued objects from the remaining rows. Row widths must match the header.
- `csv.from_objects(records, columns)` returns header and data rows using explicit column order. Missing fields and JSON null become empty strings; other selected values must be scalar strings, finite numbers, or booleans.

The default delimiter is comma; pass `"\t"` for TSV. Use a single printable ASCII character (except a quote) or tab as delimiter. Malformed quoting raises an error. Empty input decodes to an empty array; an empty field is an empty string. The helpers operate on data in memory, not files or network resources.

## Color helpers

Colors are tables with integer `r`, `g`, `b`, `a` channels from 0 to 255. Alpha defaults to 255 (opaque).

- `color.rgb(r, g, b, a?)` creates a color.
- `color.from_hex(value)` parses `#RGB`, `#RGBA`, `#RRGGBB`, or `#RRGGBBAA`.
- `color.to_hex(value, includeAlpha?)` formats uppercase hexadecimal, including alpha by default if not opaque. Pass `true` to always include it or `false` to omit it.
- `color.from_argb(value)` decodes a signed or unsigned 32-bit `0xAARRGGBB` integer.
- `color.to_argb(value)` returns an unsigned 32-bit ARGB integer.
- `color.from_rgb24(value)` / `color.to_rgb24(value)` convert 24-bit `0xRRGGBB`, with opaque alpha on decoding and discarded alpha on encoding.
- `color.mix(left, right, amount)` interpolates all four channels, with amount in `[0,1]`.
- `color.with_alpha(value, alpha)` returns a copy with a new alpha byte.
- `color.hsv(h, s, v, a?)` converts HSV to RGBA (hue in degrees, saturation/value in `[0,1]`). Hue wraps at 360 degrees.
- `color.to_hsv(value)` returns `h`, `s`, `v`, and alpha byte `a`.
- `color.composite(front, back)` uses straight-alpha source-over compositing.
- `color.gradient(left, right, count)` returns 1–4,096 evenly spaced colors (one color means the left endpoint).
- `color.invert(value)` inverts RGB while preserving alpha.
- `color.brightness(value)` returns weighted RGB brightness `(0.299*r + 0.587*g + 0.114*b) / 255`. `color.grayscale(value)` converts that brightness to gray channels, retaining alpha.

These conventions match the editor's hexadecimal color literals. They perform calculations only; they do not render anything.

## Minecraft data helpers

`minecraft` is a pure Lua module for working with supplied values. It does not query or modify the game, and is available in the local debugger.

| Function | Result |
| --- | --- |
| `minecraft.block_position(x, y, z)` | Integer `x, y, z`, rounded down. |
| `minecraft.chunk_position(x, z)` | Chunk coordinates `x, z` (16 blocks per chunk). |
| `minecraft.chunk_key(chunkX, chunkZ)` / `minecraft.parse_chunk_key(value)` | Convert integer chunk indices to/from canonical `x,z` string keys. |
| `minecraft.block_key(x, y, z)` / `minecraft.parse_block_key(value)` | Convert integer block coordinates to/from `x,y,z` string keys (y 0–255). |
| `minecraft.chunk_local(x, z)` | Offsets `x, z` within a chunk, each from 0 to 15. |
| `minecraft.chunk_bounds(chunkX, chunkZ)` | Inclusive `min_x, max_x, min_z, max_z` block bounds. |
| `minecraft.region_position(x, z)` | Region coordinates `x, z` (512 blocks per region). |
| `minecraft.chunk_region(chunkX, chunkZ)` | Region coordinates from chunk indices (32 chunks per region). |
| `minecraft.region_local_chunk(chunkX, chunkZ)` | Chunk indices within a region, 0–31. |
| `minecraft.region_bounds(regionX, regionZ)` | Inclusive theoretical 512-block region bounds, including partial regions at the world edge. |
| `minecraft.cuboid(first, second)` | Inclusive block bounds, `width`, `height`, `depth` and `volume` from two supplied `{x,y,z}` block positions. |
| `minecraft.cuboid_contains(box, point)` | Whether a supplied block position lies inside the box. |
| `minecraft.cuboid_intersection(left, right)` | Overlapping cuboid bounds and dimensions, or `nil` when disjoint. |
| `minecraft.cuboid_chunk_span(box)` | Inclusive chunk bounds `min_x, max_x, min_z, max_z` and horizontal chunk `count`. |
| `minecraft.cuboid_materials(box, thickness?)` | Block counts for `solid`, `shell`, `walls` (no floor/roof added), `floor` and `roof`, using thickness 1 by default. Counts are independent estimates and may overlap. |
| `minecraft.circle_layout(radius, thickness?)` | Boolean square grid of a block-centered disk; supplying thickness removes the inner disk to form a ring. |
| `minecraft.cylinder_materials(radius, height, thickness?)` | `solid`, `walls`, `floor`, `roof`, and `shell` counts for a cylinder. Closed shell uses one layer for each cap when present. |
| `minecraft.sphere_materials(radius, thickness?)` | Solid and shell voxel counts for a block-centered sphere. |
| `minecraft.clock(ticks)` | `day` (zero-based cycle index), `tick` (0–23999), `hour` (0–23), `minute` (0–59). Tick zero is 06:00. |
| `minecraft.clock_text(ticks)` | The world clock as `HH:MM`. |
| `minecraft.ticks_to_seconds(ticks)` / `minecraft.seconds_to_ticks(seconds)` | Nominal duration conversion at 20 ticks per second; seconds round to the nearest tick. This does not measure server performance. |
| `minecraft.convert_dimension(x, z, from, to)` | Converted `x, z` using the 8:1 Overworld (0) / Nether (-1) ratio. Does not move a player or clamp the result. |
| `minecraft.nbt_get(tag, path)` | Returns a typed node from a supplied NBT tree using up to 16 dense path steps: compound key strings and one-based list indices. `{}` returns the supplied node. Missing tags, key/index mismatches and traversal into scalar or byte/int-array values return nil. Invalid path shapes and malformed traversed containers raise errors. Keys are literal, including dots and colons. Exact long strings and tag types are preserved; no game read or conversion occurs. Requires API 37 helpers. |
| `minecraft.inventory_find(items, registry_name, damage?, capacity?)` | Matches exact registry names and optional damage/subtype in a supplied snapshot. Returns original item records sorted by slot, or an empty JSON array. Validates unique zero-based slots, positive counts and namespaced registry names; display names are optional. Capacity defaults to 36. Requires API 34 helpers. |
| `minecraft.inventory_count(items, registry_name, damage?, capacity?)` | Counts matching stack quantities using the same checks as inventory_find. Different mods with the same display name remain separate. Matching does not compare NBT or prove stacks are mergeable. See [find inventory items](../../examples/find-inventory-items.lua). Requires API 34 helpers. |
| `minecraft.inventory_summary(items, capacity?)` | `occupied`, `free`, `total_items`, and `counts` by display name. Capacity defaults to 36. |
| `minecraft.inventory_free_slots(items, capacity?)` | Sorted empty slot indices from a supplied snapshot (capacity 0–4096). |
| `minecraft.inventory_slot(items, slot, capacity?)` | Returns the supplied item at a given slot, or `nil` if empty. |
| `minecraft.inventory_diff(before, after, capacity?, identity?)` | Added/removed quantities by name (default) or registry identity (`"registry"`, API 36), sorted changed_slots and net_items. Registry mode compares registry name, count and damage; name-only changes are ignored. Quantity totals aggregate damage variants; subtype-only changes appear in changed_slots. |
| `minecraft.inventory_groups(items, capacity?, identity?)` | Groups by name (default) or registry identity (`"registry"`, API 36), then damage/subtype. Returns count and sorted slots; registry mode returns registry_name instead of name and accepts missing display names. |
| `minecraft.stack_plan(count, maxStack?)` | `full`, `remainder`, and total `stacks`; default maximum stack size 64. Supply the actual size for items with other limits. |
| `minecraft.recipe_plan(recipe, target, available?)` | `crafts`, `produced`, `extra`, `required` and `missing` ingredient counts for a desired output. |
| `minecraft.recipe_capacity(recipe, available)` | Maximum `crafts` and `produced` from the supplied ingredient counts. |
| `minecraft.blueprint_materials(layers, palette, empty?)` | Counts materials in supplied rectangular grid layers; returns `width`, `depth`, `height`, `blocks`, `empty`, and `counts`. |
| `minecraft.blueprint_rotate(layers, turns?)` | Rotates each supplied blueprint layer clockwise in quarter-turns. |
| `minecraft.blueprint_flip(layers, axis)` | Mirrors a blueprint along x, y (layer order), or z. |
| `minecraft.blueprint_heightmap(layers, empty?)` | Grid of highest nonempty layer indices, with zero for empty columns. Empty defaults to `"."`. |
| `minecraft.material_shortages(required, available)` | Object of positive missing counts. |
| `minecraft.material_merge(left, right)` | Adds material counts, retaining names from either object. |
| `minecraft.material_scale(counts, copies)` | Multiplies counts by a nonnegative integer number of copies. |
| `minecraft.material_total(counts)` | Sum of all supplied material counts. |
| `minecraft.material_stacks(counts, limits?)` | Per-material stack plans in `materials`, plus `total_stacks`; optional stack limits by material name (default 64). |

Horizontal inputs must be finite in `[-30000000, 30000000)`. Chunk indices and clock ticks must be integers; negative coordinates use floor-based indexing. Inventory inputs are dense arrays of occupied `{slot, name, count}` entries with unique zero-based slot indices and positive integer counts. Counts combine identical names regardless of damage or other item metadata.

Inventory comparison and grouping accept an optional signed integer `damage` field (missing means zero). They inspect caller-supplied records only, not live slots.

Cuboid inputs use integer block coordinates and Minecraft 1.8.9's 0–255 build height. Bounds are inclusive; volumes beyond the exact integer range of a Lua number are rejected. These functions do not load chunks or place blocks.

Circle, cylinder, and sphere calculations use integer radii 0–127, wall thickness 1–128, and cylinder heights 1–256. Shapes are mathematical, block-centered voxel estimates rather than game-generated terrain.

The original recipe calculation format takes caller-supplied `{output_count, ingredients}` tables, where `ingredients` maps names to positive integer amounts per craft. `available` maps names to nonnegative integer counts (omitted means empty for `recipe_plan`). API 66 also accepts discovered records from `mc.recipes()` with inventory stack arrays; see [crafting recipes](#crafting-recipes). The helpers do not execute crafting actions.

Blueprints are caller-supplied arrays of equal-size grids (each layer is `rows[z][x]`), capped at 65,536 total cells. The palette maps string tokens to material names. The empty token defaults to `"."`; unknown nonempty tokens raise an error. No game block IDs or placement actions are inferred.

See `examples/minecraft-data.lua` for an example that can run entirely in the local debugger.

## JSON helpers

- `json.encode(value)` serializes strings, finite numbers, booleans, tables, and `json.null`. Object keys are sorted for stable output. Cycles, mixed/sparse arrays, invalid UTF-8, and unsupported types raise an error.
- `json.decode(text)` parses JSON. Nulls use the `json.null` sentinel so array positions and object fields are preserved. Duplicate keys, trailing content, invalid escapes, malformed UTF-8, and unpaired UTF-16 surrogates raise an error.
- `json.array()` creates an empty array that encodes as `[]`; a plain empty table encodes as `{}`. `json.array(values)` marks an existing dense table as an array.
- `json.pretty(value, indent?)` encodes human-readable JSON using 0–8 spaces per level (default 2).
- `json.is_null(value)` identifies the JSON null sentinel; `json.is_array(value)` checks a valid JSON array shape, including explicitly marked empty arrays.
- `json.try_decode(text)` returns `value, nil` on success or `nil, error` on a parse failure.
- `json.clone(value)` deep-copies JSON-compatible values while preserving JSON array and null semantics. The same restrictions as encode/decode apply.
- Containers are limited to 64 nesting levels. Numeric values use Lua's floating-point representation, so JSON is not a lossless store for integers beyond the exact double-precision range.

```lua
local data = mc.player()
if data then print(json.encode(data)) end
for _, item in ipairs(mc.inventory() or {}) do
    print(item.slot, item.name, item.count)
end
```

The editor knows the result fields of player snapshots, inventory items, position, rotation, and experience. Runtime errors in the console link to their source line when the document still matches the version that ran.

## Imported Forge snapshots (local debugger only)

The optional `forge-api/` mod exports read-only, user-requested snapshots from single-player Minecraft 1.8.9. Load the JSON file in **Problems → Load snapshot**. This namespace is not the live `mc` API: it reads captured data only, and returns a fresh copy of tables so scripts cannot modify the stored snapshot.

- `snapshot.available()` indicates whether a snapshot was imported.
- `snapshot.data()`, `snapshot.player()`, `snapshot.position()`, `snapshot.rotation()` and `snapshot.experience()` return captured records.
- `snapshot.world()` returns `time`, `total_time`, `raining`, `thundering`, `daytime`, `difficulty`, and `biome`.
- `snapshot.inventory()` returns occupied `{slot,name,count,damage}` entries; `snapshot.inventory_slot(slot)` returns one item from slot 0–35; `snapshot.held_item()` returns the item selected at capture.
- `snapshot.world_time()`, `snapshot.fps()`, and `snapshot.captured_at()` return the world clock, FPS, and capture timestamp in epoch milliseconds.

Except for `available()`, functions return `nil` when no snapshot is imported. See `examples/snapshot-report.lua` and `forge-api/README.md`.

## Verification commands

`npm run workspace:test` checks files, profile persistence/isolation, corruption recovery, quotas and blocked links across mapping profiles and menus. `npm run drawing:test` checks native pixels, opacity, curves, images, sized text, resource cleanup and mapped drawing lifetimes.

`npm run network:test` checks real HTTP/HTTPS, TCP/UDP, partial data, cancellation, limits, loopback servers and runtime replacement across the mapped fixture clients. `node native/payload/tests/pipe-test.cjs --network --network-external` additionally checks a trusted public HTTPS endpoint. TLS fixtures are public test-only keys/certificates, not application credentials.

`npm run scripts:test` exercises the actual [autoclicker](../../examples/autoclicker.lua) and [hotbar guardian](../../examples/hotbar-guardian.lua) chunks. Deterministic scenarios cover timing, paired intervals, focus/GUI/world/held-input gates, cancellation, stale-context recovery, exact typed-NBT comparisons, inventory changes and failures. Disposable JVM checks exercise real mapped controller attacks, NBT reads and hotbar selection across OneClient, named and vanilla/Lunar aliases. Only the fixture's missing Windows foreground window is substituted; game actions and inventory bindings remain native.

The clicker uses Lua's RNG for its timing policies. Its configured CPS is a base-cycle target: Butterfly can add paired requests, and scheduled client calls add latency. It does not implement OS clicks, block mining, click audio or recorded timing profiles. Counters report dispatched requests, not damage or server acknowledgement. Known stale-context rejections skip the request and recheck gates; mapping failures and unexpected exceptions stop the script.

The guardian compares exact registry labels and custom NBT, then rereads inventory state before selecting a replacement. The current API has no atomic compare-and-select action, so a later game/server update can still race selection. A player can briefly exist without a world; these examples initialize from mc.world and track world lifecycle events rather than treating mc.in_world alone as a world guarantee.

The Lunar unlocker design depends on client-specific Java services, dynamic proxies and reversible object restoration. Catfood's copied-data Lua API has no Java reflection/proxy bridge, so that component cannot be faithfully transpiled into a working script today. Badlion does not expose Lunar's cosmetic services. Supporting it requires a native client adapter with script-owned teardown; no simulated unlocker is included.

`npm test` runs editor, protocol, persistence, and desktop UI checks. `npm run native:test` builds the DLL and runs the complete disposable Java fixture matrix. `npm run registry:test` checks that cached members keep observing item/block registry replacement/updates, mod subclasses, virtual dispatch, live entity labels, malformed registrations and recovery across all three mappings. Individual scenarios remain available through `node native/payload/tests/pipe-test.cjs`, including `--runtime --json`, `--profile=lunar`, `--profile=named`, `--menu`, `--stall-tasks`, and `--changed-player`.

## Settings and localization

`mc.settings()` copies `{fov, gamma, gui_scale, language, force_unicode_font, hide_gui, perspective}` on the client thread. It works at menus and returns nil before GameSettings exists. FOV is the configured value, not a zoom/sprint-adjusted camera FOV; gamma preserves finite modded values. `gui_scale` is the configured integer (0 means Auto), not the calculated pixel scale factor. Perspective is 0 first person, 1 rear third person, 2 front third person. Each call returns an independent table; changing it does not change Minecraft. Subtitles are absent because vanilla 1.8.9 does not support them.

`mc.translate(key, ...)` uses Minecraft I18n and the currently loaded language resources, including resource-pack/mod keys. It returns nil for an unknown key or an uninitialized language resource set. A present empty translation returns `""`; a translation identical to its key is still returned. Language/resource reloads are observed on the next call. Formatting follows the game, including its `Format error: ...` result for mismatched argument types.

Keys must be valid UTF-8, at most 256 UTF-16 units, without control characters. At most 16 arguments are accepted: strings (valid UTF-8, at most 1024 UTF-16 units, no NUL), finite numbers, or booleans. Exactly representable integers through 2^53-1 are boxed as Java longs; other numbers as doubles. Templates are capped at 4096 UTF-16 units and 32 percent-format tokens; argument indices are at most 16 and width/precision at most 4096. Results are capped at 16384 UTF-16 units. Invalid/oversized data, unavailable mappings, or a language resource change during the query raise a Lua error; no game objects escape the query.

`minecraft.strip_formatting(text)` removes section-sign codes `0-9`, `a-f`, `k-o`, and `r`, case-insensitively. Ordinary Unicode, ampersand codes, unknown section-sign codes, and a trailing section sign are preserved. This helper works in the local debugger too. Settings and translation require the connected native runtime.

See [display/language example](../../examples/display-language.lua). `npm run display:test` exercises all three mappings and a menu start, missing-game and stalled-task errors, copied fields, resource changes, mod keys, Unicode, typed formatting, missing resources, limits, malformed data, recovery and runtime reload. Live-client validation remains outstanding.

## General raycasting

`local hit, status = mc.raycast(from, to, options)` casts a finite segment through the current world's block collision ray tracer on the client thread. Both points are tables with raw numeric `x`, `y`, `z` fields; numeric strings and missing/metatable-supplied fields are rejected. Coordinates are bounded to -30000000 through 30000000. Segment length must be greater than zero and at most 96 blocks (with floating-point rounding tolerance). This limit keeps all directions below vanilla 1.8.9's internal 200 voxel-step limit.

| Status | Result |
| --- | --- |
| `"hit"` | `hit = {x, y, z, face, hit_position={x,y,z}, distance}`. Integer block coordinates, face down/up/north/south/west/east, exact world hit point, and Euclidean distance from `from`. |
| `"miss"` | `hit = nil`; the game found no blocking shape on the tested segment. |
| `"unloaded"` | `hit = nil`; the required area is unavailable, so visibility is unknown. |
| `"no_world"` | `hit = nil`; there is no local player/world, including at menus. |

Options are an optional table with only these boolean fields, both defaulting to false:

- `stop_on_liquid`: use the game's liquid collision checks. Source/flowing-liquid behavior follows the installed game and mods.
- `ignore_non_collidable`: pass Minecraft's `ignoreBlockWithoutBoundingBox` flag, skipping blocks with no collision bounding box. This flag can also skip liquids even when `stop_on_liquid` is true.

The query checks the loaded horizontal bounding rectangle of the segment, expanded by one block for adjacent collision-state reads. This conservative check may return `unloaded` for a missing chunk beside the exact ray. It requests no chunk loads. Actual shape intersections, including slabs, fences, resource/mod block behavior and start-inside behavior, follow Minecraft's tracer. Entity intersections are not part of this terrain query.

Use `status == "miss"` to establish a clear terrain ray to a copied mob/player point; nil alone also includes unavailable data. A ray to an entity's center tests that point, rather than the whole entity or its rendered pixels. Supplied points remain the caller's snapshots; the query does not track a moving entity's identity. Player/world changes during client callbacks, malformed hit fields, off-segment hits, invalid inputs and stalled tasks raise Lua errors. Every result is an independent copy.

See [raycast and mob line-of-sight example](../../examples/raycast.lua). `npm run raycast:test` covers all three mappings, faces and distances, arbitrary/negative/diagonal segments, thin shapes, liquids and options, canonical fields, bounds, unavailable worlds/terrain, malformed data, context changes, recovery, examples, runtime reload and stalled tasks. Live-client validation remains outstanding.

## Game item icons

`local image, reason = mc.item_icon(slot, options)` captures a copied live stack using Minecraft's GUI item renderer, then returns the existing owned image-handle type. Use it in `mc.draw({{type="image", x=..., y=..., x2=..., y2=..., image=image}})`. Handles expose readonly width/height and idempotent `image:close()`. This requires managed Execute.

| Option | Default | Meaning |
| --- | --- | --- |
| `source` | `"inventory"` | `"inventory"`: player slots 0-35; `"armor"`: 0 boots, 1 leggings, 2 chestplate, 3 helmet; `"container"`: the actual slotNumber in the current container, 0-32767. Missing container slot IDs raise errors. |
| `size` | `32` | Output width and height, integer 16-128 pixels. Rendering uses an 18x18 logical canvas, including padding for normal count/durability overlays. |
| `overlays` | `true` | Include the game's stack-count and durability rendering together. |
| `glint` | `true` | Use the game's effect-capable GUI item renderer. False uses its ordinary GUI item renderer. |

The stack is copied with its item identity, metadata and bounded NBT. Registered mod items, 3D models, NBT-dependent variants and current resource-pack textures are resolved by the running game renderer. The game applies its normal overlay/glint rules; enabling glint does not enchant an item. An empty/zero-count slot returns `nil,"empty"`; an absent player returns `nil,"no_player"` before graphics work. Worlds are optional for an existing inventory. Invalid arguments, mappings, changed player/world/inventory/slot/container/window context, invalid copies, unsupported graphics conditions, renderer failures and timeouts raise Lua errors.

Timed-out client waits also count toward the script execution budget.

Icons are snapshots: count/durability overlays, animated textures and enchantment glint are captured at that instant. Refresh explicitly after NBT-only edits, animation changes or a resource-pack reload. Cache icons and redraw their handles; do not capture them on every drawing frame. [Item-icon HUD example](../../examples/item-icons.lua) refreshes on held-item/selection/world changes, uses F8 for an explicit refresh, and draws the cached image at 10 Hz.

Each run may retain 64 icon images, separate from the eight decoded `mc.load_image` images. A submitted frame retains its icon even after its Lua handle closes; clear/replace that frame to release the reference. Closed icons cannot be submitted again. At most 32 capture requests per second per run are accepted, including empty slots. Quota/rate limits and image-decoding failures return nil plus a descriptive reason. Icons are released on collection, main-task completion when no callbacks remain, Stop, failure and runtime retirement using the existing image cleanup. At maximum dimensions the retained icon pixel storage is bounded to 4 MiB per run, outside the Lua-memory budget; temporary encoded PNG bytes count toward the Lua guard. PNGs are bounded to 128 KiB each.

Capture runs on the client/OpenGL thread in a private framebuffer, with transparent background and top-down image conversion. It requires a compatible OpenGL 1.5 context with EXT framebuffer support and an idle shader program. It restores saved framebuffer/read/draw/renderbuffer bindings, pack/unpack buffers, matrices/stacks, attributes, Minecraft GlStateManager caches, atlas filter state and RenderItem zLevel in cleanup, including renderer failures. Mod-specific shader/render-hook compatibility and live-client visuals remain unverified. The local debugger does not simulate game rendering.

`npm run icons:test` uses a hidden real LWJGL OpenGL context through all three mapping profiles. It checks exact PNG pixels/alpha/orientation, mod-item colors, overlays/glint options, slot sources, dimensions, copied-stack isolation, malformed inputs/data, context changes, shader guards, renderer failure recovery, graphics/cache/atlas restoration, temporary GPU-object deletion, image ownership/lifetimes, quotas, GC, Stop/failure, runtime reload, menus and stalled tasks. The compile/test dependency is the existing game LWJGL 2.9.3 jar in the Gradle cache (or `CATFOOD_LWJGL_JAR`); tests also use its Windows natives jar/directory (`CATFOOD_LWJGL_NATIVES`). These dependencies are supplied by the game in production and are not bundled in Catfood.

## Minecraft font text

API 78 extends the existing drawing and text helpers. Use `font="minecraft"` on a normal text command, with optional `shadow=true`. System-font commands retain their existing behavior. Minecraft formatting codes (section sign plus 0-9/a-f/k-o/r), Unicode glyphs supported by the installed game, resource-pack font textures and the active FontRenderer's rendering are used directly. Obfuscated text is a captured frame of its random glyphs.

```lua
local options = {font="minecraft", size=18, shadow=true}
local width, height = mc.measure_text("Hello", options)
local shortened = mc.truncate_text("A long message", 160, options)
local lines = mc.wrap_text("A longer message", 160, options)
mc.draw({{type="text", x=40, y=40, text=shortened,
          font="minecraft", size=18, shadow=true, color="#FFFFFF"}})
```

`mc.measure_text(text, size_or_options)`, `mc.truncate_text(text, width, size_or_options)` and `mc.wrap_text(text, width, size_or_options)` accept their original numeric size argument or an options table containing only `font` (`"system"` or `"minecraft"`), optional integer `size` 8-128, and optional boolean `shadow`. Shadows require the Minecraft font. Omitted size uses the configured game's FONT_HEIGHT for Minecraft text; system defaults are unchanged. Size is the game's base font height scaled into raw display pixels, independently of the configured GUI scale.

Minecraft measurements include a one-logical-pixel margin around the normal font-height/advance box, plus one logical pixel for a shadow. This protects italic/underline/shadow overhang. Bounds are rounded up to display pixels. Empty/format-only text has zero width and the usual measured height. Text commands use the same bounds for left/center/right alignment; x,y anchor the padded image. Opacity is applied during image composition, so changing position, alignment or opacity reuses the raster. Color sets the base text color; section-sign colors/styles can override it, and reset returns to the base color.

Single-line text is bounded to 256 UTF-16 units and valid UTF-8 without NUL/CR/LF. Minecraft wrapping accepts LF breaks within the same 256-unit total. Layout keeps formatting pairs and Unicode surrogate pairs together, carries active colors/styles across wrapped lines, and gives a glyph wider than the requested width its own line. Truncation retains whole formatting tokens and tests the ellipsis with the active style. Measurements/layout use the current game's getStringWidth behavior and work at menus; they require the connected runtime but do not require managed Execute. Drawing remains managed-only.

Rendered text is bounded to 2048 pixels wide, 512 pixels high and 131072 pixels total. Measure/truncate/wrap first when using large sizes. A frame may contain at most 16 Minecraft text commands within the existing 128 total commands. Each run keeps a 16-entry LRU cache keyed by text, size, shadow, base color and resource generation. At most 64 cache misses per second are accepted; cache hits perform no client-task rendering. The underlying font-image pool is bounded to 32 live images including retained frames (at most 16 MiB of pixel storage per run). Image/cache userdata and temporary encoded bytes count toward the Lua memory guard; bitmap pixels have the stated separate bound. Internal rasters share the existing image compositor and cleanup, while public item-image and loaded-image quotas remain independent.

One shared weak resource-manager observer advances the generation on resource reload. It retains no client/world/script, and is reused across scripts and native runtime reloads. Resource reloads invalidate cached labels, including font-pack changes that keep the same FontRenderer instance. `mc.clear_draw()` evicts the run's text cache as well as clearing the frame; it can refresh direct mod font replacements outside the resource-reload path. Main completion, Stop, failure and runtime retirement release owned cache/frame images. As with item icons, rendering uses the shared guarded offscreen OpenGL path; an unavailable/incompatible graphics context, active shader program, renderer failure or changed font/resources during a query raises a Lua error. Previous frames are replaced only after a complete valid frame has been prepared.

See [Minecraft-font HUD example](../../examples/minecraft-font.lua). `npm run fonts:test` covers all three mappings and menus, native metrics and scaling, formatting/Unicode layout, real textured-glyph pixels, colors/shadows, cache hits/eviction/limits, pack-reload invalidation, one-observer lifetime, malformed data, renderer/context failure recovery, graphics/font-state restoration, native reload and Stop. Item-icon, system-drawing and app regression suites also apply. Live Minecraft font/resource-pack visuals and custom mod renderers remain unverified.
