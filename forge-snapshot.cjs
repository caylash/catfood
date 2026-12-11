const MAX_BYTES = 256 * 1024;
const SOURCE = 'catfood-forge-1.8.9';

function invalid(field) {
    throw Error(`Invalid Forge snapshot: ${field}`);
}
function record(value, field) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(field);
    return value;
}
function string(value, field) {
    if (
        typeof value !== 'string' ||
        !value.length ||
        Buffer.byteLength(value) > 4096 ||
        !value.isWellFormed()
    )
        invalid(field);
    return value;
}
function number(value, field, min = -Infinity, max = Infinity) {
    if (!Number.isFinite(value) || value < min || value > max) invalid(field);
    return value;
}
function integer(value, field, min = -Number.MAX_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER) {
    if (!Number.isSafeInteger(value)) invalid(field);
    return number(value, field, min, max);
}
function boolean(value, field) {
    if (typeof value !== 'boolean') invalid(field);
    return value;
}

function validateForgeSnapshot(value) {
    const root = record(value, 'document');
    if (root.schema !== 1 || root.source !== SOURCE) invalid('unsupported schema or source');
    const p = record(root.player, 'player'),
        w = record(root.world, 'world'),
        c = record(root.client, 'client');
    const pos = record(p.position, 'position'),
        rot = record(p.rotation, 'rotation'),
        xp = record(p.experience, 'experience');
    if (!Array.isArray(root.inventory) || root.inventory.length > 36) invalid('inventory');
    const slots = new Set();
    const inventory = Array.from(root.inventory, (item) => {
        item = record(item, 'inventory item');
        const slot = integer(item.slot, 'slot', 0, 35);
        if (slots.has(slot)) invalid('duplicate inventory slot');
        slots.add(slot);
        return {
            slot,
            name: string(item.name, 'item name'),
            count: integer(item.count, 'item count', 1, 2147483647),
            damage: integer(item.damage, 'item damage', -2147483648, 2147483647),
        };
    }).sort((a, b) => a.slot - b.slot);
    return {
        schema: 1,
        source: SOURCE,
        captured_at: integer(root.captured_at, 'captured_at', 1, 8640000000000000),
        player: {
            name: string(p.name, 'player name'),
            position: {
                x: number(pos.x, 'position.x'),
                y: number(pos.y, 'position.y'),
                z: number(pos.z, 'position.z'),
            },
            rotation: {
                yaw: number(rot.yaw, 'rotation.yaw'),
                pitch: number(rot.pitch, 'rotation.pitch'),
            },
            experience: {
                level: integer(xp.level, 'experience.level', 0),
                total: integer(xp.total, 'experience.total', 0),
                progress: number(xp.progress, 'experience.progress', 0, 1),
            },
            health: number(p.health, 'health', 0),
            max_health: number(p.max_health, 'max_health', 0),
            food_level: integer(p.food_level, 'food_level', 0, 20),
            saturation: number(p.saturation, 'saturation', 0),
            armor: integer(p.armor, 'armor', 0),
            dimension: integer(p.dimension, 'dimension'),
            selected_slot: integer(p.selected_slot, 'selected_slot', 0, 8),
            eye_height: number(p.eye_height, 'eye_height', 0),
            on_ground: boolean(p.on_ground, 'on_ground'),
            creative: boolean(p.creative, 'creative'),
            spectator: boolean(p.spectator, 'spectator'),
            alive: boolean(p.alive, 'alive'),
        },
        world: {
            time: integer(w.time, 'world.time'),
            total_time: integer(w.total_time, 'world.total_time', 0),
            raining: boolean(w.raining, 'raining'),
            thundering: boolean(w.thundering, 'thundering'),
            daytime: boolean(w.daytime, 'daytime'),
            difficulty: string(w.difficulty, 'difficulty'),
            biome: string(w.biome, 'biome'),
        },
        inventory,
        client: { fps: integer(c.fps, 'fps', 0) },
    };
}

function parseForgeSnapshot(text) {
    if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_BYTES)
        invalid('file exceeds 256 KiB or is not text');
    let value;
    try {
        value = JSON.parse(text);
    } catch {
        invalid('malformed JSON');
    }
    return validateForgeSnapshot(value);
}
module.exports = { MAX_BYTES, parseForgeSnapshot, validateForgeSnapshot };
