import assert from 'node:assert/strict';
import {
    analyzeLua,
    visibleSymbols,
    resolveLuaSymbol,
    completionSymbols,
    maskLua,
    findLuaCall,
} from '../../src/lua-intelligence.mjs';
const source =
    'local count = 1\nlocal function total(x, y)\n local inner = 2\n return x + y + inner\nend\nlocal data = {name="block", size=3}\nprint(total(count, 2))\n';
const inside = source.indexOf('return'),
    outside = source.lastIndexOf('print');
const analysis = analyzeLua(source, outside);
const networkSource =
    'local web=require("http")\nlocal response,problem=web.get("https://example.com")\nlocal net=require "socket"\nlocal client=net.tcp()\nlocal datagram=net.udp()\nlocal listener=net.tcp()\nlocal accepted=listener:accept()';
const networkAnalysis = analyzeLua(networkSource),
    networkAt = networkSource.length;
assert.deepEqual(resolveLuaSymbol(networkAnalysis, networkAt, 'web.request').params, ['options']);
assert.equal(resolveLuaSymbol(networkAnalysis, networkAt, 'response.status').type, 'number');
assert.equal(resolveLuaSymbol(networkAnalysis, networkAt, 'response.body').type, 'string');
assert.deepEqual(resolveLuaSymbol(networkAnalysis, networkAt, 'client.connect').params, [
    'host',
    'port',
]);
assert.deepEqual(resolveLuaSymbol(networkAnalysis, networkAt, 'datagram.sendto').params, [
    'data',
    'host',
    'port',
]);
assert.equal(resolveLuaSymbol(networkAnalysis, networkAt, 'accepted.send').kind, 'function');
const storageSource =
    'local files=require("fs")\nlocal settings=require "config"\nlocal info=files.stat("x")\nlocal w,h=mc.measure_text("hello",16)\nlocal image=mc.load_image("bytes")';
const storageAnalysis = analyzeLua(storageSource),
    storageAt = storageSource.length;
assert.deepEqual(resolveLuaSymbol(storageAnalysis, storageAt, 'files.writefile').params, [
    'path',
    'content',
]);
assert.equal(resolveLuaSymbol(storageAnalysis, storageAt, 'info.modified').type, 'number');
assert.deepEqual(resolveLuaSymbol(storageAnalysis, storageAt, 'settings.useProfile').params, [
    'name',
]);
assert.equal(resolveLuaSymbol(storageAnalysis, storageAt, 'mc.load_image').returns, 'userdata|nil');
assert.equal(resolveLuaSymbol(storageAnalysis, storageAt, 'image.width').type, 'number');
assert.equal(resolveLuaSymbol(storageAnalysis, storageAt, 'image.close').kind, 'function');
const packetSource =
    'local wire=require("packets")\nlocal capture=wire.capture()\nlocal status=wire.status()\nlocal rows=wire.poll()\nlocal packet=rows[1]';
const packetAnalysis = analyzeLua(packetSource),
    packetAt = packetSource.length;
assert.equal(resolveLuaSymbol(packetAnalysis, packetAt, 'capture.disconnect').kind, 'function');
assert.equal(resolveLuaSymbol(packetAnalysis, packetAt, 'status.connected').type, 'boolean');
assert.equal(resolveLuaSymbol(packetAnalysis, packetAt, 'packet.data').type, 'string|nil');
assert.deepEqual(resolveLuaSymbol(packetAnalysis, packetAt, 'wire.send').params, [
    'id',
    'data',
    'timeout?',
]);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.drop_item').returns, 'boolean');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.drop_item').params, ['all?']);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.light').returns, 'number|nil');
const biomeSource = 'local biome=mc.biome(0,64,0)';
assert.equal(
    resolveLuaSymbol(analyzeLua(biomeSource), biomeSource.length, 'biome.name').type,
    'string',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(biomeSource), biomeSource.length, 'biome.temperature').type,
    'number',
);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.mobs').returns, 'table|nil');
for (const name of ['game_focused', 'screen_open', 'key_down'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, 'boolean');
const inputSource =
    'local held=mc.key_down("A")\nlocal opened=mc.screen_open()\nlocal focused=mc.game_focused()';
for (const name of ['paused', 'singleplayer'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.daytime').returns, 'boolean|nil');
const difficultySource = 'local difficulty=mc.difficulty()';
const entitySource = 'local target=mc.target_entity()';
const clientInfoSource = 'local client=mc.client()\nlocal window=mc.window()';
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.close_container').params, ['window_id']);
const heldSource = 'local item=mc.held_item()';
for (const field of ['id', 'registry_name'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(heldSource), heldSource.length, 'item.' + field).type,
        field === 'id' ? 'number' : 'string',
    );
for (const name of ['use_item', 'interact_block'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.draw').returns, 'number');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.clear_draw').returns, 'nil');
const screenSource = 'local screen=mc.screen()';
assert.equal(
    resolveLuaSymbol(analyzeLua(screenSource), screenSource.length, 'screen.class_name').type,
    'string',
);
for (const name of ['on_screen_change', 'on_container_change'])
    assert.equal(
        resolveLuaSymbol(analysis, outside, 'catfood.' + name).returnShape.members.get('disconnect')
            .kind,
        'function',
    );
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.item_nbt').returns, 'table|nil');
const blockEntitiesSource = 'local tiles=mc.block_entities()\nlocal tile=tiles[1]';
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.block_entities').returns, 'table|nil');
assert.equal(
    resolveLuaSymbol(analyzeLua(blockEntitiesSource), blockEntitiesSource.length, 'tile.distance')
        .type,
    'number',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(blockEntitiesSource), blockEntitiesSource.length, 'tile.type_id')
        .type,
    'string|nil',
);
const blockEntitySource = 'local block=mc.block_entity(0,64,0,true)';
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.block_entity').returns, 'table|nil');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.block_entity').params, [
    'x',
    'y',
    'z',
    'include_nbt?',
]);
assert.equal(
    resolveLuaSymbol(analyzeLua(blockEntitySource), blockEntitySource.length, 'block.type_id').type,
    'string|nil',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(blockEntitySource), blockEntitySource.length, 'block.nbt.type')
        .type,
    'string',
);
const nbtSource = 'local nbt=mc.item_nbt()';
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.nbt_get').returns, 'table|nil');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'minecraft.nbt_get').params, ['tag', 'path']);
const foundNbt = 'local tag=minecraft.nbt_get(root,{"ench",1,"lvl"})';
assert.equal(resolveLuaSymbol(analyzeLua(foundNbt), foundNbt.length, 'tag.type').type, 'string');
assert.equal(resolveLuaSymbol(analyzeLua(nbtSource), nbtSource.length, 'nbt.type').type, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.inventory_count').returns, 'number');
const foundSource = 'local found=minecraft.inventory_find(items,"mod:item")\nlocal item=found[1]';
assert.equal(
    resolveLuaSymbol(analyzeLua(foundSource), foundSource.length, 'item.registry_name').type,
    'string',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(foundSource), foundSource.length, 'item.slot').type,
    'number',
);
for (const name of ['open_inventory', 'stop_using_item'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, 'nil');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.interact_entity').returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.attack_entity').returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.container_nbt').returns, 'table|nil');
const inventorySnapshotSource = 'local snap=mc.inventory_snapshot()\nlocal item=snap.armor[1]';
assert.equal(
    resolveLuaSymbol(
        analyzeLua(inventorySnapshotSource),
        inventorySnapshotSource.length,
        'item.slot',
    ).type,
    'number',
);
assert.equal(
    resolveLuaSymbol(
        analyzeLua(inventorySnapshotSource),
        inventorySnapshotSource.length,
        'snap.cursor_item.registry_name',
    ).type,
    'string',
);
const groupedRegistrySource =
    'local groups=minecraft.inventory_groups_by_registry(items)\nlocal group=groups[1]';
assert.equal(
    resolveLuaSymbol(
        analyzeLua(groupedRegistrySource),
        groupedRegistrySource.length,
        'group.registry_name',
    ).type,
    'string',
);
assert.equal(
    resolveLuaSymbol(
        analysis,
        outside,
        'minecraft.inventory_diff_by_registry',
    ).returnShape.members.get('net_items').type,
    'number',
);
const typedEntitySource = 'local target=mc.target_entity()\nlocal block=mc.block(0,64,0)';
assert.equal(
    resolveLuaSymbol(analyzeLua(typedEntitySource), typedEntitySource.length, 'target.class_name')
        .type,
    'string',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(typedEntitySource), typedEntitySource.length, 'block.registry_name')
        .type,
    'string',
);
const cursorSource = 'local cursor=mc.cursor_item()';
for (const name of ['cursor.count', 'cursor.damage', 'cursor.max_damage'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(cursorSource), cursorSource.length, name).type,
        'number',
    );
assert.equal(
    resolveLuaSymbol(analyzeLua(cursorSource), cursorSource.length, 'cursor.damageable').type,
    'boolean',
);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.set_sprinting').params, ['enabled']);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.click_slot').params, [
    'window_id',
    'slot',
    'button?',
    'action?',
]);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.blocks').params, [
    'positions',
    'include_properties?',
]);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.blocks').returns, 'table|nil');
const blocksSource = 'local blocks=mc.blocks({{x=0,y=64,z=0}},true)\nlocal block=blocks[1]';
assert.equal(
    resolveLuaSymbol(analyzeLua(blocksSource), blocksSource.length, 'block.registry_name').type,
    'string',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(blocksSource), blocksSource.length, 'block.properties').type,
    'table|nil',
);
for (const name of ['click_slot', 'quick_move', 'swap_hotbar', 'close_container'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, 'nil');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.swing_hand').returns, 'nil');
for (const name of ['client.fps', 'client.window.width', 'window.height'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(clientInfoSource), clientInfoSource.length, name).type,
        'number',
    );
for (const name of ['client.window.fullscreen', 'client.screen_open', 'window.focused'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(clientInfoSource), clientInfoSource.length, name).type,
        'boolean',
    );
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.mouse_down').returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.window_focused').returns, 'boolean');
const mouseConnection = 'local connection=catfood.on_mouse(2,function() end)';
assert.equal(
    resolveLuaSymbol(analyzeLua(mouseConnection), mouseConnection.length, 'connection.disconnect')
        .kind,
    'function',
);
const nearbyPlayerSource =
    'local players=mc.players()\nlocal other=players[1]\nlocal nearest=mc.nearest_player()';
for (const name of ['other.id', 'other.position.x', 'nearest.health', 'nearest.bounds.max_z'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(nearbyPlayerSource), nearbyPlayerSource.length, name).type,
        'number',
    );
for (const name of ['other.uuid', 'nearest.name'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(nearbyPlayerSource), nearbyPlayerSource.length, name).type,
        'string',
    );
const containerSource =
    'local container=mc.container()\nlocal slots=container.slots\nlocal slot=slots[1]';
const worldSnapshotSource = 'local world=mc.world()';
for (const name of ['world.time', 'world.total_time', 'world.difficulty.id'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(worldSnapshotSource), worldSnapshotSource.length, name).type,
        'number',
    );
assert.equal(
    resolveLuaSymbol(
        analyzeLua(worldSnapshotSource),
        worldSnapshotSource.length,
        'world.difficulty.name',
    ).type,
    'string',
);
for (const name of ['world.raining', 'world.thundering', 'world.daytime'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(worldSnapshotSource), worldSnapshotSource.length, name).type,
        'boolean',
    );
for (const name of ['container.window_id', 'slot.slot', 'slot.item.damage', 'slot.item.max_stack'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(containerSource), containerSource.length, name).type,
        'number',
    );
assert.equal(
    resolveLuaSymbol(analyzeLua(containerSource), containerSource.length, 'slot.item.name').type,
    'string',
);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.hud_message').params, ['message']);
for (const name of ['target.id', 'target.distance', 'target.position.z', 'target.bounds.max_y'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(entitySource), entitySource.length, name).type,
        'number',
    );
assert.equal(
    resolveLuaSymbol(analyzeLua(entitySource), entitySource.length, 'target.name').type,
    'string',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(difficultySource), difficultySource.length, 'difficulty.id').type,
    'number',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(difficultySource), difficultySource.length, 'difficulty.name').type,
    'string',
);
const effectSource =
    'local effects=mc.effects()\nlocal effect=effects[1]\nlocal speed=mc.effect(1)';
for (const name of ['effect.id', 'effect.amplifier', 'effect.duration', 'speed.level'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(effectSource), effectSource.length, name).type,
        'number',
    );
for (const name of ['effect.ambient', 'speed.particles'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(effectSource), effectSource.length, name).type,
        'boolean',
    );
assert.equal(
    resolveLuaSymbol(analyzeLua(effectSource), effectSource.length, 'speed.name').type,
    'string',
);
for (const name of ['held', 'opened', 'focused'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(inputSource), inputSource.length, name).type,
        'boolean',
    );
const mobSource = 'local mobs=mc.mobs()\nlocal mob=mobs[1]\nlocal nearest=mc.nearest_mob()';
const mobAnalysis = analyzeLua(mobSource);
for (const name of ['mob.position.x', 'mob.bounds.max_y', 'nearest.health', 'nearest.id'])
    assert.equal(resolveLuaSymbol(mobAnalysis, mobSource.length, name).type, 'number');
assert.equal(resolveLuaSymbol(mobAnalysis, mobSource.length, 'mob.name').type, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.mob_esp').returns, 'number');
assert(resolveLuaSymbol(analysis, outside, 'mc.clear_esp'));
for (const [name, type] of Object.entries({
    absorption: 'number|nil',
    using_item: 'boolean|nil',
    item_use_ticks: 'number|nil',
    item_use_remaining: 'number|nil',
    sleeping: 'boolean|nil',
}))
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, type);
const itemUseSource = 'local p=mc.player()';
for (const name of ['absorption', 'item_use_ticks', 'item_use_remaining'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(itemUseSource), itemUseSource.length, 'p.' + name).type,
        'number',
    );
for (const name of ['using_item', 'sleeping'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(itemUseSource), itemUseSource.length, 'p.' + name).type,
        'boolean',
    );
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.armor_slot').returns, 'table|nil');
const armorSource =
    'local boots=mc.armor_slot(0)\nlocal held=mc.held_item()\nlocal items=mc.inventory()\nlocal item=items[1]';
const armorAnalysis = analyzeLua(armorSource);
for (const prefix of ['boots', 'held', 'item']) {
    assert.equal(
        resolveLuaSymbol(armorAnalysis, armorSource.length, prefix + '.max_stack').type,
        'number',
    );
    assert.equal(
        resolveLuaSymbol(armorAnalysis, armorSource.length, prefix + '.damageable').type,
        'boolean',
    );
    assert.equal(
        resolveLuaSymbol(armorAnalysis, armorSource.length, prefix + '.durability').type,
        'number|nil',
    );
}
for (const [name, type] of Object.entries({
    saturation: 'number|nil',
    world_total_time: 'number|nil',
    raining: 'boolean|nil',
    thundering: 'boolean|nil',
}))
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, type);
for (const [name, type] of Object.entries({
    fall_distance: 'number|nil',
    air: 'number|nil',
    creative: 'boolean|nil',
    flying: 'boolean|nil',
    allow_flying: 'boolean|nil',
}))
    assert.equal(resolveLuaSymbol(analysis, outside, 'mc.' + name).returns, type);
const playerStateSource = 'local state=mc.player()';
for (const name of ['fall_distance', 'air'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(playerStateSource), playerStateSource.length, 'state.' + name)
            .type,
        'number',
    );
for (const name of ['creative', 'flying', 'allow_flying'])
    assert.equal(
        resolveLuaSymbol(analyzeLua(playerStateSource), playerStateSource.length, 'state.' + name)
            .type,
        'boolean',
    );
for (const name of [
    'in_world',
    'player_name',
    'position',
    'health',
    'rotation',
    'velocity',
    'on_ground',
    'food_level',
    'selected_slot',
    'held_item',
    'dimension',
    'sprinting',
    'sneaking',
    'armor',
    'experience',
    'world_time',
    'fps',
    'chat',
    'player_uuid',
    'max_health',
    'eye_height',
    'eye_position',
    'look_direction',
    'alive',
    'in_water',
    'in_lava',
    'burning',
    'ticks_existed',
    'hurt_time',
    'select_slot',
    'local_message',
])
    assert(resolveLuaSymbol(analysis, outside, 'mc.' + name));
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.position').url, undefined);
assert(visibleSymbols(analysis, inside).some((s) => s.name === 'inner'));
assert(!visibleSymbols(analysis, outside).some((s) => s.name === 'inner'));
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'total').params, ['x', 'y']);
assert.equal(resolveLuaSymbol(analysis, outside, 'total').location.start.line, 2);
assert(completionSymbols(analysis, outside, 'math.').some((s) => s.label === 'ceil'));
assert(completionSymbols(analysis, outside, 'data.').some((s) => s.label === 'name'));
assert.equal(resolveLuaSymbol(analysis, outside, 'string.format').params[0], 'format');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'unpack').params, ['list', 'i?', 'j?']);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'math.atan2').params, ['y', 'x']);
assert(resolveLuaSymbol(analysis, outside, 'table.move'));
for (const name of ['char', 'len', 'codepoint', 'codes', 'offset', 'charpattern'])
    assert(resolveLuaSymbol(analysis, outside, 'utf8.' + name));
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'utf8.len').returnTypes, [
    'number|nil',
    'number|nil',
]);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'utf8.valid').returnTypes, [
    'boolean',
    'number|nil',
]);
assert.equal(resolveLuaSymbol(analysis, outside, 'utf8.sub').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'utf8.chars').returns, 'table');
for (const name of ['pad_left', 'pad_right', 'center', 'truncate'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'utf8.' + name).returns, 'string');
for (const [name, returns] of Object.entries({
    trim: 'string',
    starts_with: 'boolean',
    ends_with: 'boolean',
    split: 'table',
}))
    assert.equal(resolveLuaSymbol(analysis, outside, 'text.' + name).returns, returns);
assert(completionSymbols(analysis, outside, 'text.').some((s) => s.label === 'split'));
for (const [name, returns] of Object.entries({
    contains: 'boolean',
    replace: 'string',
    count: 'number',
    lines: 'table',
    is_blank: 'boolean',
}))
    assert.equal(resolveLuaSymbol(analysis, outside, 'text.' + name).returns, returns);
for (const name of ['indent', 'dedent', 'pad_left', 'pad_right', 'center'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'text.' + name).returns, 'string');
for (const name of ['remove_prefix', 'remove_suffix'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'text.' + name).returns, 'string');
for (const [name, returns] of Object.entries({ map: 'table', filter: 'table', reduce: 'any' }))
    assert.equal(resolveLuaSymbol(analysis, outside, 'array.' + name).returns, returns);
assert(completionSymbols(analysis, outside, 'array.').some((s) => s.label === 'map'));
assert.equal(resolveLuaSymbol(analysis, outside, 'json.pretty').returns, 'string');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'json.try_decode').returnTypes, [
    'any|nil',
    'string|nil',
]);
assert.equal(resolveLuaSymbol(analysis, outside, 'json.is_array').returns, 'boolean');
for (const name of [
    'reverse',
    'unique',
    'concat',
    'sorted',
    'slice',
    'group_by',
    'zip',
    'flatten',
    'chunk',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'array.' + name).returns, 'table');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'array.find').returnTypes, [
    'any|nil',
    'number|nil',
]);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'array.partition').returnTypes, [
    'table',
    'table',
]);
assert.equal(resolveLuaSymbol(analysis, outside, 'array.any').returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'array.contains').returns, 'boolean');
for (const name of ['union', 'intersection', 'difference', 'symmetric_difference'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'array.' + name).returns, 'table');
for (const name of ['flat_map', 'enumerate', 'range', 'repeat_value'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'array.' + name).returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'array.index_of').returns, 'number|nil');
for (const name of [
    'keys',
    'values',
    'entries',
    'merge',
    'pick',
    'omit',
    'map_values',
    'filter',
    'rename_keys',
    'invert',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'object.' + name).returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'object.count').returns, 'number');
assert.equal(resolveLuaSymbol(analysis, outside, 'object.has').returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'object.get').returns, 'any|nil');
assert(completionSymbols(analysis, outside, 'object.').some((s) => s.label === 'merge'));
for (const name of ['clamp', 'round', 'lerp', 'sign', 'remap', 'wrap', 'snap', 'smoothstep'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'number.' + name).returns, 'number');
for (const name of ['is_finite', 'approx_equal'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'number.' + name).returns, 'boolean');
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'number.divmod').returnTypes, [
    'number',
    'number',
]);
assert.equal(resolveLuaSymbol(analysis, outside, 'number.is_integer').returns, 'boolean');
assert(completionSymbols(analysis, outside, 'number.').some((s) => s.label === 'clamp'));
assert.equal(resolveLuaSymbol(analysis, outside, 'duration.format').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'duration.parse').returns, 'number');
for (const name of ['number', 'percent', 'bytes'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'fmt.' + name).returns, 'string');
const durationData = 'local elapsed=duration.parts(90)';
assert.equal(
    resolveLuaSymbol(analyzeLua(durationData), durationData.length, 'elapsed.minutes').type,
    'number',
);
for (const name of [
    'new',
    'map',
    'rotate',
    'transpose',
    'flip',
    'size',
    'crop',
    'overlay',
    'from_text',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'grid.' + name).returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'grid.count').returns, 'number');
assert.equal(resolveLuaSymbol(analysis, outside, 'grid.to_text').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'grid.bounds').returns, 'table|nil');
assert.equal(resolveLuaSymbol(analysis, outside, 'grid.flood_fill').returns, 'table');
for (const name of ['replace', 'resize', 'tile'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'grid.' + name).returns, 'table');
for (const name of [
    'mean',
    'median',
    'percentile',
    'variance',
    'stddev',
    'weighted_mean',
    'covariance',
    'correlation',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'stats.' + name).returns, 'number|nil');
for (const name of ['cumulative_sum', 'moving_average', 'histogram', 'normalize'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'stats.' + name).returns, 'table');
const statData = 'local summary=stats.summary({1,2})';
assert.equal(
    resolveLuaSymbol(analyzeLua(statData), statData.length, 'summary.count').type,
    'number',
);
assert.equal(resolveLuaSymbol(analysis, outside, 'csv.decode').returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'csv.encode').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'csv.to_objects').returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'csv.from_objects').returns, 'table');
const csvData = 'local rows=csv.decode("a,b")\nlocal cell=rows[1][2]';
assert.equal(resolveLuaSymbol(analyzeLua(csvData), csvData.length, 'cell').type, 'string');
for (const name of [
    'rgb',
    'from_hex',
    'from_argb',
    'from_rgb24',
    'mix',
    'with_alpha',
    'hsv',
    'to_hsv',
    'composite',
    'gradient',
    'invert',
    'grayscale',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'color.' + name).returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'color.brightness').returns, 'number');
assert.equal(resolveLuaSymbol(analysis, outside, 'color.to_hex').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'color.to_argb').returns, 'number');
const colorData = 'local rgba=color.from_hex("#c93")';
assert.equal(resolveLuaSymbol(analyzeLua(colorData), colorData.length, 'rgba.a').type, 'number');
for (const name of [
    'block_position',
    'chunk_position',
    'chunk_local',
    'chunk_bounds',
    'region_position',
    'clock',
    'convert_dimension',
    'inventory_summary',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.' + name).returns, 'table');
for (const name of [
    'chunk_region',
    'region_local_chunk',
    'region_bounds',
    'inventory_free_slots',
    'stack_plan',
])
    assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.' + name).returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.inventory_slot').returns, 'table|nil');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.cuboid_contains').returns, 'boolean');
assert.equal(
    resolveLuaSymbol(analysis, outside, 'minecraft.cuboid_intersection').returns,
    'table|nil',
);
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.clock_text').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.chunk_key').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.block_key').returns, 'string');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.seconds_to_ticks').returns, 'number');
const boxData = 'local box=minecraft.cuboid({x=0,y=1,z=0},{x=1,y=2,z=1})';
assert.equal(resolveLuaSymbol(analyzeLua(boxData), boxData.length, 'box.volume').type, 'number');
for (const name of ['circle_layout', 'cylinder_materials', 'sphere_materials'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.' + name).returns, 'table');
const recipeData = 'local plan=minecraft.recipe_plan({output_count=4,ingredients={Wood=1}}, 5)';
assert.equal(
    resolveLuaSymbol(analyzeLua(recipeData), recipeData.length, 'plan.produced').type,
    'number',
);
const blueprintData =
    'local blueprint=minecraft.blueprint_materials({}, {})\nlocal stacks=minecraft.material_stacks({})';
const blueprintAnalysis = analyzeLua(blueprintData);
assert.equal(
    resolveLuaSymbol(blueprintAnalysis, blueprintData.length, 'blueprint.blocks').type,
    'number',
);
assert.equal(
    resolveLuaSymbol(blueprintAnalysis, blueprintData.length, 'stacks.total_stacks').type,
    'number',
);
for (const name of ['blueprint_rotate', 'blueprint_flip', 'blueprint_heightmap'])
    assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.' + name).returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.material_total').returns, 'number');
assert.equal(resolveLuaSymbol(analysis, outside, 'minecraft.material_merge').returns, 'table');
assert.equal(resolveLuaSymbol(analysis, outside, 'snapshot.available').returns, 'boolean');
assert.equal(resolveLuaSymbol(analysis, outside, 'snapshot.inventory_slot').returns, 'table|nil');
const capturedSource =
    'local p=snapshot.player()\nlocal world=snapshot.world()\nlocal item=snapshot.inventory()[1]';
const capturedAnalysis = analyzeLua(capturedSource);
assert.equal(
    resolveLuaSymbol(capturedAnalysis, capturedSource.length, 'p.position.x').type,
    'number',
);
assert.equal(
    resolveLuaSymbol(capturedAnalysis, capturedSource.length, 'world.biome').type,
    'string',
);
assert.equal(resolveLuaSymbol(capturedAnalysis, capturedSource.length, 'item.name').type, 'string');
const diffData =
    'local diff=minecraft.inventory_diff({}, {})\nlocal groups=minecraft.inventory_groups({})\nlocal name=groups[1].name';
const diffAnalysis = analyzeLua(diffData);
assert.equal(resolveLuaSymbol(diffAnalysis, diffData.length, 'diff.net_items').type, 'number');
assert.equal(resolveLuaSymbol(diffAnalysis, diffData.length, 'name').type, 'string|nil');
const offlineData =
    'local chunk=minecraft.chunk_bounds(1,2)\nlocal clock=minecraft.clock(6000)\nlocal inventory=minecraft.inventory_summary({})';
const offlineAnalysis = analyzeLua(offlineData);
assert.equal(resolveLuaSymbol(offlineAnalysis, offlineData.length, 'chunk.max_x').type, 'number');
assert.equal(resolveLuaSymbol(offlineAnalysis, offlineData.length, 'clock.hour').type, 'number');
assert.equal(
    resolveLuaSymbol(offlineAnalysis, offlineData.length, 'inventory.free').type,
    'number',
);
for (const name of [
    'rawlen',
    'table.pack',
    'table.unpack',
    'string.pack',
    'string.unpack',
    'math.tointeger',
    'math.type',
    'math.maxinteger',
]) {
    assert.equal(
        resolveLuaSymbol(analysis, outside, name),
        undefined,
        `Unsupported suggestion: ${name}`,
    );
}
const jump = 'goto done\n::done::\nlocal count=1\nprint(count)';
assert(analyzeLua(jump, jump.length).complete);
const partial = 'local function example(arg)\n local count = 2\n math.';
const partialAnalysis = analyzeLua(partial, partial.length);
assert(visibleSymbols(partialAnalysis, partial.length).some((s) => s.name === 'arg'));
assert(visibleSymbols(partialAnalysis, partial.length).some((s) => s.name === 'count'));
const sameLine = 'local data = {size=2}; data.';
assert(
    completionSymbols(analyzeLua(sameLine), sameLine.length, 'data.').some(
        (s) => s.label === 'size',
    ),
);
const methods =
    'local account = { ["balance"] = 10, detail = { name = "test" } }\naccount["active"] = true\nfunction account:update(amount)\n return self.balance + amount\nend\naccount:update(3)';
const methodAnalysis = analyzeLua(methods),
    call = methods.lastIndexOf('account:update');
assert.deepEqual(resolveLuaSymbol(methodAnalysis, call, 'account:update').params, ['amount']);
assert.deepEqual(resolveLuaSymbol(methodAnalysis, call, 'account.update').params, [
    'self',
    'amount',
]);
assert.deepEqual(
    completionSymbols(methodAnalysis, call, 'account:').map((s) => s.label),
    ['update'],
);
assert.equal(
    resolveLuaSymbol(methodAnalysis, methods.indexOf('self.balance'), 'self.balance').type,
    'number',
);
assert.equal(resolveLuaSymbol(methodAnalysis, call, 'account.active').type, 'boolean');
assert.deepEqual(resolveLuaSymbol(methodAnalysis, call, 'account.detail.name:sub').params, [
    'i',
    'j?',
]);
const shadow = 'local number=1\ndo\n local number="inner"\n print(number)\nend';
assert.equal(
    resolveLuaSymbol(analyzeLua(shadow), shadow.indexOf('number="'), 'number').type,
    'string',
);
const aliases =
    'local m=math\nlocal upper=string.upper\nlocal text=upper("hello")\nlocal data={size=2}\nlocal copy=data\nlocal value=1\nprint(value)\nvalue=table.concat({"x","y"})\nprint(value)';
const aliasAnalysis = analyzeLua(aliases),
    end = aliases.length;
assert(completionSymbols(aliasAnalysis, end, 'm.').some((s) => s.label === 'ceil'));
assert.deepEqual(resolveLuaSymbol(aliasAnalysis, end, 'upper').params, ['s']);
assert.equal(resolveLuaSymbol(aliasAnalysis, end, 'text').type, 'string');
assert.equal(resolveLuaSymbol(aliasAnalysis, end, 'copy.size').type, 'number');
assert.equal(
    resolveLuaSymbol(aliasAnalysis, aliases.indexOf('print(value)'), 'value').type,
    'number',
);
assert.equal(resolveLuaSymbol(aliasAnalysis, end, 'value').type, 'string');
assert.equal(resolveLuaSymbol(aliasAnalysis, end, 'value').location.start.line, 6);
assert(completionSymbols(aliasAnalysis, end, 'value:').some((s) => s.label === 'sub'));
const returns =
    'local length=table.getn({1,2})\nlocal rounded=math.ceil(2.3)\nlocal equal=rawequal(1,1)\nlocal status=coroutine.status(c)';
const resultAnalysis = analyzeLua(returns);
for (const [name, type] of [
    ['length', 'number'],
    ['rounded', 'number'],
    ['equal', 'boolean'],
    ['status', 'string'],
])
    assert.equal(resolveLuaSymbol(resultAnalysis, returns.length, name).type, type);
const annotated =
    '--- Format a name.\n---@param name string The display name.\n---@return string\nlocal function greet(name)\n return name:upper()\nend\n---@type string\nlocal pending\nlocal answer=greet("Ada")';
const docAnalysis = analyzeLua(annotated),
    docFunction = resolveLuaSymbol(docAnalysis, annotated.length, 'greet');
assert.equal(docFunction.description, 'Format a name.');
assert.equal(docFunction.parameterDocs.name.type, 'string');
assert.equal(docFunction.parameterDocs.name.description, 'The display name.');
assert.equal(docFunction.returns, 'string');
assert.equal(resolveLuaSymbol(docAnalysis, annotated.indexOf('name:upper'), 'name').type, 'string');
assert.equal(resolveLuaSymbol(docAnalysis, annotated.length, 'pending').type, 'string');
assert(
    completionSymbols(docAnalysis, annotated.length, 'answer:').some((s) => s.label === 'upper'),
);
const multiple =
    'local whole,fraction=math.modf(3.2)\nlocal changed,count=string.gsub("abc","a","d")\nlocal ok,result=pcall(function() return 1 end)\nlocal first,second=(math.modf(3.2))\nlocal one,two,three=math.modf(3.2),"x"\nlocal prefix,a,b="x",math.frexp(2)\n---@return string, number\nlocal function pair() return "x", 1 end\nlocal label,total=pair()\n---@return boolean\n---@return string\nlocal function checked() return true, "x" end\nlocal success,message=checked()\nlocal left,right\nleft,right=math.modf(2.5)';
const multiAnalysis = analyzeLua(multiple);
for (const [name, type] of Object.entries({
    whole: 'number',
    fraction: 'number',
    changed: 'string',
    count: 'number',
    ok: 'boolean',
    result: 'any',
    first: 'number',
    second: 'nil',
    one: 'number',
    two: 'string',
    three: 'nil',
    prefix: 'string',
    a: 'number',
    b: 'number',
    label: 'string',
    total: 'number',
    success: 'boolean',
    message: 'string',
    left: 'number',
    right: 'number',
})) {
    assert.equal(resolveLuaSymbol(multiAnalysis, multiple.length, name).type, type, name);
}
assert.deepEqual(resolveLuaSymbol(multiAnalysis, multiple.length, 'pair').returnTypes, [
    'string',
    'number',
]);
assert.deepEqual(resolveLuaSymbol(multiAnalysis, multiple.length, 'checked').returnTypes, [
    'boolean',
    'string',
]);
const branch = 'local value=1\nif flag then value="text" end\nprint(value)';
const gameData =
    'local p=mc.player()\nlocal pos=mc.position()\nlocal getPos=mc.position\nlocal other=getPos()\nlocal items=mc.inventory()\nlocal item=items[1]\nlocal label=json.encode({ok=true})';
const gameAnalysis = analyzeLua(gameData);
const directItem = 'local items=mc.inventory()\nlocal name=items[1].name';
assert.equal(resolveLuaSymbol(analyzeLua(directItem), directItem.length, 'name').type, 'string');
assert.equal(resolveLuaSymbol(gameAnalysis, gameData.length, 'p.experience.level').type, 'number');
assert.equal(resolveLuaSymbol(gameAnalysis, gameData.length, 'p.held_item.name').type, 'string');
assert.equal(resolveLuaSymbol(gameAnalysis, gameData.length, 'p.uuid').type, 'string');
assert.equal(resolveLuaSymbol(gameAnalysis, gameData.length, 'p.max_health').type, 'number');
assert.equal(resolveLuaSymbol(gameAnalysis, gameData.length, 'p.alive').type, 'boolean');
const viewData = 'local eye=mc.eye_position()\nlocal look=mc.look_direction()';
assert.equal(resolveLuaSymbol(analyzeLua(viewData), viewData.length, 'eye.y').type, 'number');
assert(
    completionSymbols(analyzeLua(viewData), viewData.length, 'look.').some((s) => s.label === 'z'),
);
const worldData =
    'local p=mc.block_position()\nlocal hit=mc.target_block()\nlocal block=mc.block(12,64,-8)';
const worldAnalysis = analyzeLua(worldData);
assert.equal(resolveLuaSymbol(worldAnalysis, worldData.length, 'p.z').type, 'number');
assert.equal(resolveLuaSymbol(worldAnalysis, worldData.length, 'hit.x').type, 'number');
assert.equal(resolveLuaSymbol(worldAnalysis, worldData.length, 'block.metadata').type, 'number');
assert.equal(resolveLuaSymbol(worldAnalysis, worldData.length, 'block.id').type, 'number');
assert(
    completionSymbols(worldAnalysis, worldData.length, 'block.name:').some(
        (s) => s.label === 'sub',
    ),
);
const connected = 'local connection=catfood.on_tick(function(tick) end)';
assert.equal(
    resolveLuaSymbol(analyzeLua(connected), connected.length, 'connection.disconnect').kind,
    'function',
);
assert(
    completionSymbols(analyzeLua(connected), connected.length, 'connection.').some(
        (s) => s.label === 'disconnect',
    ),
);
for (const timer of ['after', 'every', 'on_world_join', 'on_world_leave']) {
    const source = `local timer=catfood.${timer}(${timer.startsWith('on_') ? '' : '0.1,'}function() end)`;
    assert.equal(
        resolveLuaSymbol(analyzeLua(source), source.length, 'timer.disconnect').kind,
        'function',
    );
}
assert.equal(resolveLuaSymbol(analyzeLua(''), 0, 'task.wait').returns, 'number');
assert.equal(resolveLuaSymbol(analyzeLua(''), 0, 'task.spawn').returns, 'thread');
assert.equal(resolveLuaSymbol(analyzeLua(''), 0, 'task.delay').returns, 'thread');
assert.equal(resolveLuaSymbol(analyzeLua(''), 0, 'task.cancel').returns, 'boolean');
assert(completionSymbols(gameAnalysis, gameData.length, 'pos.').some((s) => s.label === 'x'));
assert(completionSymbols(gameAnalysis, gameData.length, 'other.').some((s) => s.label === 'z'));
assert.equal(resolveLuaSymbol(gameAnalysis, gameData.length, 'item.slot').type, 'number');
assert(completionSymbols(gameAnalysis, gameData.length, 'label:').some((s) => s.label === 'sub'));
assert.equal(resolveLuaSymbol(analyzeLua(branch), branch.length, 'value').type, 'number');
const signature = 'math.max(1, string.len("a,b"), ';
assert.equal(findLuaCall(maskLua(signature), signature.length).name, 'math.max');
assert.equal(findLuaCall(maskLua(signature), signature.length).commas, 2);
const comments = '-- local fake = 3\nlocal real = "-- argument, ("\n';
assert(!analyzeLua(comments).symbols.some((s) => s.name === 'fake'));
console.log('Lua IntelliSense tests passed');
assert(
    !completionSymbols(analysis, outside, 'minecraft.').some(
        (s) =>
            s.label === 'inventory_groups_by_registry' || s.label === 'inventory_diff_by_registry',
    ),
);
assert.equal(
    resolveLuaSymbol(analysis, outside, 'minecraft.inventory_groups_by_registry').deprecated,
    true,
);
assert.equal(
    resolveLuaSymbol(analysis, outside, 'minecraft.inventory_diff_by_registry').deprecated,
    true,
);
const projectedSource = 'local result=mc.project(points)\nlocal p=result.points[1]';
assert.equal(
    resolveLuaSymbol(analyzeLua(projectedSource), projectedSource.length, 'p.visible').type,
    'boolean',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(projectedSource), projectedSource.length, 'p.depth').type,
    'number|nil',
);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.project').params, ['objects', 'kind?']);
const projectedBox = 'local result=mc.project(bounds,"box")\nlocal box=result.boxes[1]';
assert.equal(
    resolveLuaSymbol(analyzeLua(projectedBox), projectedBox.length, 'box.visible').type,
    'boolean',
);
assert.equal(
    resolveLuaSymbol(analyzeLua(projectedBox), projectedBox.length, 'box.width').type,
    'number|nil',
);

assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.set_rotation').params, ['yaw', 'pitch']);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.set_rotation').returns, 'nil');

assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.block').params, [
    'x',
    'y',
    'z',
    'include_properties?',
]);
const blockPropertiesSource = 'local block=mc.block(0,64,0,true)';
assert.equal(
    resolveLuaSymbol(
        analyzeLua(blockPropertiesSource),
        blockPropertiesSource.length,
        'block.properties',
    ).type,
    'table|nil',
);

const guiDimensionsSource = 'local screen=mc.screen()';
for (const field of ['width', 'height'])
    assert.equal(
        resolveLuaSymbol(
            analyzeLua(guiDimensionsSource),
            guiDimensionsSource.length,
            'screen.' + field,
        ).type,
        'number',
    );

assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.screen').params, ['include_buttons?']);
const guiButtonsSource = 'local screen=mc.screen(true)\nlocal button=screen.buttons[1]';
for (const [field, type] of [
    ['id', 'number'],
    ['label', 'string|nil'],
    ['enabled', 'boolean'],
])
    assert.equal(
        resolveLuaSymbol(analyzeLua(guiButtonsSource), guiButtonsSource.length, 'button.' + field)
            .type,
        type,
    );

assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.click_gui').params, ['x', 'y', 'button?']);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.click_gui').returns, 'boolean');

assert.deepEqual(resolveLuaSymbol(analysis, outside, 'mc.type_gui').params, ['text', 'key?']);
assert.equal(resolveLuaSymbol(analysis, outside, 'mc.type_gui').returns, 'number');

const resourceSource =
    "local r=require('registry')\nlocal entry=r.get('items','minecraft:diamond')\nlocal entries,total=r.list('sounds')\nlocal first=entries[1]";
const resourceAnalysis = analyzeLua(resourceSource);
assert.equal(
    resolveLuaSymbol(resourceAnalysis, resourceSource.length, 'entry.registry_name').type,
    'string',
);
assert.equal(
    resolveLuaSymbol(resourceAnalysis, resourceSource.length, 'first.id').type,
    'number|nil',
);
assert(
    completionSymbols(resourceAnalysis, resourceSource.length, 'r.').some(
        (s) => s.label === 'list',
    ),
);
const soundSource =
    "local audio=require('sound')\nlocal handle=audio.play('minecraft:random.click')";
assert(
    completionSymbols(analyzeLua(soundSource), soundSource.length, 'audio.').some(
        (s) => s.label === 'stop',
    ),
);
assert.deepEqual(resolveLuaSymbol(analysis, outside, 'sound.play').params, [
    'identifier',
    'volume?',
    'pitch?',
]);

const utilitySource =
    "local d=require('data')\nlocal digest=d.hash('sha256','value')\nlocal controls=require('input')\nlocal cursor=controls.cursor()";
const utilityAnalysis = analyzeLua(utilitySource);
assert.equal(resolveLuaSymbol(utilityAnalysis, utilitySource.length, 'digest').type, 'string|nil');
assert.equal(
    resolveLuaSymbol(utilityAnalysis, utilitySource.length, 'cursor.gui_x').type,
    'number',
);
assert(
    completionSymbols(utilityAnalysis, utilitySource.length, 'd.').some((s) => s.label === 'hmac'),
);
assert(
    completionSymbols(utilityAnalysis, utilitySource.length, 'controls.').some(
        (s) => s.label === 'release',
    ),
);

const boardSource =
    'local b=mc.scoreboard()\nlocal objective=b.objectives[1]\nlocal score=objective.scores[1]\nlocal team=b.teams[1]\nlocal member=team.members[1]\nlocal connection,problem=catfood.on_chat(function(message)print(message.text)end)';
const boardAnalysis = analyzeLua(boardSource);
assert.equal(resolveLuaSymbol(boardAnalysis, boardSource.length, 'score.value').type, 'number');
assert.equal(resolveLuaSymbol(boardAnalysis, boardSource.length, 'team.color').type, 'string');
assert.equal(resolveLuaSymbol(boardAnalysis, boardSource.length, 'member').type, 'string');
assert.equal(resolveLuaSymbol(boardAnalysis, boardSource.length, 'b.sidebar').type, 'table|nil');
assert.equal(resolveLuaSymbol(boardAnalysis, boardSource.length, 'problem').type, 'string|nil');
assert(
    completionSymbols(boardAnalysis, boardSource.length, 'connection.').some(
        (s) => s.label === 'disconnect',
    ),
);

const connectionSource =
    'local roster=mc.tab_list()\nlocal remote=roster[1]\nlocal server=mc.server()\nlocal block=mc.target_block()\nlocal entity=mc.target_entity()';
const connectionAnalysis = analyzeLua(connectionSource);
for (const [name, type] of Object.entries({
    'remote.uuid': 'string',
    'remote.ping': 'number',
    'remote.display_name': 'string|nil',
    'remote.game_mode_id': 'number|nil',
    'server.singleplayer': 'boolean',
    'server.brand': 'string|nil',
    'block.face': 'string',
    'block.hit_position.x': 'number',
    'entity.hit_position.z': 'number',
}))
    assert.equal(
        resolveLuaSymbol(connectionAnalysis, connectionSource.length, name).type,
        type,
        name,
    );
assert(
    completionSymbols(connectionAnalysis, connectionSource.length, 'remote.').some(
        (s) => s.label === 'game_mode',
    ),
);

const recipeSource =
    "local recipes,total=mc.recipes('minecraft:stick')\nlocal recipe=recipes[1]\nlocal ingredient=recipe.ingredients[1]\nlocal option=ingredient.options[1]\nlocal plan=minecraft.recipe_plan(recipe,4,mc.inventory())\nlocal allocation=plan.allocations[1]";
const recipeAnalysis = analyzeLua(recipeSource);
for (const [name, type] of Object.entries({
    total: 'number',
    'recipe.kind': 'string',
    'recipe.supported': 'boolean',
    'recipe.output.registry_name': 'string',
    'ingredient.slot': 'number',
    'option.wildcard': 'boolean',
    'option.damage': 'number',
    'plan.craftable': 'boolean|nil',
    'allocation.ingredient': 'number',
    'allocation.slot': 'number',
}))
    assert.equal(resolveLuaSymbol(recipeAnalysis, recipeSource.length, name).type, type, name);
assert(
    completionSymbols(recipeAnalysis, recipeSource.length, 'recipe.').some(
        (s) => s.label === 'ingredients',
    ),
);

const compressionSource =
    "local codec=require('compression')\nlocal packed,problem=codec.compress('test','zstd')\nlocal restored,err=compression.decompress(packed,'zstd')";
const compressionAnalysis = analyzeLua(compressionSource);
for (const name of ['packed', 'problem', 'restored', 'err'])
    assert.equal(
        resolveLuaSymbol(compressionAnalysis, compressionSource.length, name).type,
        'string|nil',
        name,
    );
assert(
    completionSymbols(compressionAnalysis, compressionSource.length, 'codec.').some(
        (s) => s.label === 'decompress',
    ),
);

const eventSource =
    "local bus=require('events')\nlocal subscription=bus.once('healthChange',function(payload)print(payload.current)end)\nlocal removed=events.off(subscription)\nlocal disconnected=subscription:disconnect()";
const eventAnalysis = analyzeLua(eventSource);
assert(completionSymbols(eventAnalysis, eventSource.length, 'bus.').some((s) => s.label === 'on'));
assert(
    completionSymbols(eventAnalysis, eventSource.length, 'subscription.').some(
        (s) => s.label === 'disconnect',
    ),
);
assert.equal(resolveLuaSymbol(eventAnalysis, eventSource.length, 'removed').type, 'boolean');
assert.equal(resolveLuaSymbol(eventAnalysis, eventSource.length, 'disconnected').type, 'boolean');
const blockWatchSource = 'local watcher=events.watch_blocks({{x=0,y=64,z=0}},function(event)end)';
assert.equal(
    resolveLuaSymbol(analyzeLua(blockWatchSource), blockWatchSource.length, 'watcher.disconnect')
        .kind,
    'function',
);
assert(
    completionSymbols(eventAnalysis, eventSource.length, 'bus.').some(
        (s) => s.label === 'watch_blocks',
    ),
);
const eventStatsSource =
    'local stats=events.stats()\nlocal removed=events.clear()\nlocal names=events.names()\nlocal first=names[1]';
const eventStatsAnalysis = analyzeLua(eventStatsSource);
for (const [name, type] of Object.entries({
    'stats.subscriptions': 'number',
    'stats.watched_blocks': 'number',
    'stats.sampling': 'boolean',
    'stats.by_event': 'table',
    removed: 'number',
    first: 'string',
}))
    assert.equal(
        resolveLuaSymbol(eventStatsAnalysis, eventStatsSource.length, name).type,
        type,
        name,
    );

const displaySource =
    "local settings=mc.settings()\nlocal label=mc.translate('menu.singleplayer')\nlocal clean=minecraft.strip_formatting(label)";
const displayAnalysis = analyzeLua(displaySource);
for (const [name, type] of Object.entries({
    'settings.fov': 'number',
    'settings.gamma': 'number',
    'settings.gui_scale': 'number',
    'settings.language': 'string',
    'settings.hide_gui': 'boolean',
    'settings.force_unicode_font': 'boolean',
    'settings.perspective': 'number',
    label: 'string|nil',
    clean: 'string',
}))
    assert.equal(resolveLuaSymbol(displayAnalysis, displaySource.length, name).type, type, name);
assert(
    completionSymbols(displayAnalysis, displaySource.length, 'settings.').some(
        (s) => s.label === 'language',
    ),
);

const raySource =
    'local hit,status=mc.raycast({x=0,y=64,z=0},{x=8,y=64,z=0})\nlocal point=hit.hit_position';
const rayAnalysis = analyzeLua(raySource);
for (const [name, type] of Object.entries({
    hit: 'table',
    'hit.x': 'number',
    'hit.face': 'string',
    'hit.distance': 'number',
    'point.x': 'number',
    'point.y': 'number',
    'point.z': 'number',
    status: 'string',
}))
    assert.equal(resolveLuaSymbol(rayAnalysis, raySource.length, name).type, type, name);
assert(
    completionSymbols(rayAnalysis, raySource.length, 'hit.').some(
        (s) => s.label === 'hit_position',
    ),
);

assert.equal(resolveLuaSymbol(rayAnalysis, raySource.length, 'mc.raycast').returns, 'table|nil');
assert.deepEqual(resolveLuaSymbol(rayAnalysis, raySource.length, 'mc.raycast').returnTypes, [
    'table|nil',
    'string',
]);

const iconSource =
    "local image,reason=mc.item_icon(0,{source='inventory'})\nlocal width=image.width\nlocal height=image.height";
const iconAnalysis = analyzeLua(iconSource);
for (const [name, type] of Object.entries({
    width: 'number',
    height: 'number',
    reason: 'string|nil',
}))
    assert.equal(resolveLuaSymbol(iconAnalysis, iconSource.length, name).type, type, name);
assert.equal(resolveLuaSymbol(iconAnalysis, iconSource.length, 'image.close').kind, 'function');
assert.equal(
    resolveLuaSymbol(iconAnalysis, iconSource.length, 'mc.item_icon').returns,
    'userdata|nil',
);

const gameFontSource =
    "local width,height=mc.measure_text('Text',{font='minecraft',size=18,shadow=true})\nlocal shortened=mc.truncate_text('Text',80,{font='minecraft'})\nlocal lines=mc.wrap_text('Text',80,{font='minecraft'})";
const gameFontAnalysis = analyzeLua(gameFontSource);
for (const [name, type] of Object.entries({
    width: 'number',
    height: 'number',
    shortened: 'string',
    lines: 'table',
}))
    assert.equal(resolveLuaSymbol(gameFontAnalysis, gameFontSource.length, name).type, type, name);
assert(
    resolveLuaSymbol(
        gameFontAnalysis,
        gameFontSource.length,
        'mc.measure_text',
    ).description.includes('minecraft'),
);
