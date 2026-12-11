import luaparse from 'luaparse';

// Static LuaJIT 5.1 editor reference. No runtime probing or execution.
const manual = 'https://www.lua.org/manual/5.1/manual.html#pdf-';
const extensions = 'https://luajit.org/extensions.html';
const functions = (prefix, rows) =>
    rows.map(([name, params, description, url]) => ({
        name: prefix ? prefix + '.' + name : name,
        kind: 'function',
        params: params ? params.split(', ') : [],
        description,
        url: url || manual + (prefix ? prefix + '.' + name : name),
    }));
const globals = functions('', [
    ['print', '...', 'Writes values as readable text.'],
    ['type', 'value', 'Returns the Lua type name of a value.'],
    ['tostring', 'value', 'Converts a value to a string.'],
    ['tonumber', 'value, base?', 'Converts a string or number to a numeric value.'],
    ['pairs', 'table', 'Iterates over key-value pairs in a table.'],
    ['ipairs', 'table', 'Iterates over consecutive integer indices starting at one.'],
    ['next', 'table, index?', 'Returns the next key and value from a table.'],
    [
        'assert',
        'value, message?',
        'Returns its arguments if the first is truthy; otherwise raises an error.',
    ],
    ['error', 'message, level?', 'Raises an error with the supplied message.'],
    ['pcall', 'fn, ...', 'Calls a function and reports success or an error.'],
    [
        'xpcall',
        'fn, handler, ...',
        'Calls a function with a supplied error handler.',
        extensions + '#xpcall',
    ],
    ['select', 'index, ...', 'Returns selected variadic arguments or their count.'],
    ['rawget', 'table, index', 'Reads a table entry without invoking its metatable.'],
    ['rawset', 'table, index, value', 'Sets a table entry without invoking its metatable.'],
    ['rawequal', 'a, b', 'Compares two values without invoking equality metamethods.'],
    ['unpack', 'list, i?, j?', 'Returns a range of sequence values.'],
    ['getmetatable', 'value', 'Returns the value metatable, when available.'],
    ['setmetatable', 'table, metatable', 'Sets the metatable of a Lua table.'],
    [
        'load',
        'source, chunkname?, mode?, env?',
        'Compiles a Lua source string or reader. Catfood accepts text chunks only.',
    ],
    [
        'loadstring',
        'source, chunkname?, mode?, env?',
        'Compiles Lua source. Catfood accepts text chunks only.',
    ],
    [
        'require',
        'name',
        'Returns a built-in runtime module: http/socket (API 58), fs/config (API 59), packets (API 60), registry/sound (API 61), data/input (API 62), compression (API 67), events (API 68). Other module names and file loading are unavailable.',
    ],
]);
const libraries = {
    utf8: functions('utf8', [
        [
            'char',
            '...',
            'Encodes Unicode scalar values as UTF-8. Surrogates and values outside 0 to 0x10FFFF are rejected.',
        ],
        [
            'len',
            'text, first?, last?',
            'Counts characters starting within a byte range. Returns nil and the invalid byte position for malformed UTF-8.',
        ],
        [
            'codepoint',
            'text, first?, last?',
            'Returns code points starting within a byte range. Defaults to the first character; rejects malformed UTF-8.',
        ],
        ['codes', 'text', 'Iterates over byte positions and code points. Rejects malformed UTF-8.'],
        [
            'offset',
            'text, count, position?',
            'Finds a character byte position, or nil beyond the string. Count zero finds the start of the containing character; assumes valid UTF-8.',
        ],
    ]).map((symbol) => ({
        ...symbol,
        url: 'https://www.lua.org/manual/5.3/manual.html#pdf-' + symbol.name,
    })),
    bit: functions('bit', [
        ['tobit', 'x', 'Normalizes a number to a signed 32-bit integer.'],
        ['bnot', 'x', 'Bitwise NOT.'],
        ['band', 'x, ...', 'Bitwise AND.'],
        ['bor', 'x, ...', 'Bitwise OR.'],
        ['bxor', 'x, ...', 'Bitwise XOR.'],
        ['lshift', 'x, n', 'Shifts bits left.'],
        ['rshift', 'x, n', 'Logical right shift.'],
        ['arshift', 'x, n', 'Arithmetic right shift.'],
        ['rol', 'x, n', 'Rotates bits left.'],
        ['ror', 'x, n', 'Rotates bits right.'],
        ['bswap', 'x', 'Reverses the four bytes of an integer.'],
        ['tohex', 'x, digits?', 'Formats an integer as hexadecimal.'],
    ]).map((symbol) => ({ ...symbol, url: 'https://bitop.luajit.org/api.html' })),
    math: functions('math', [
        ['abs', 'x', 'Absolute value.'],
        ['ceil', 'x', 'Rounds upward to an integer.'],
        ['floor', 'x', 'Rounds downward to an integer.'],
        ['min', 'x, ...', 'Returns the smallest argument.'],
        ['max', 'x, ...', 'Returns the largest argument.'],
        ['sqrt', 'x', 'Square root.'],
        ['sin', 'x', 'Sine of an angle in radians.'],
        ['cos', 'x', 'Cosine of an angle in radians.'],
        ['tan', 'x', 'Tangent of an angle in radians.'],
        ['asin', 'x', 'Inverse sine.'],
        ['acos', 'x', 'Inverse cosine.'],
        ['atan', 'x', 'Inverse tangent in radians.'],
        ['atan2', 'y, x', 'Angle of a vector in radians.'],
        ['deg', 'x', 'Converts radians to degrees.'],
        ['rad', 'x', 'Converts degrees to radians.'],
        ['sinh', 'x', 'Hyperbolic sine.'],
        ['cosh', 'x', 'Hyperbolic cosine.'],
        ['tanh', 'x', 'Hyperbolic tangent.'],
        ['exp', 'x', 'Raises the natural exponential base to x.'],
        ['log', 'x, base?', 'Logarithm of x with an optional base.', extensions + '#lua52'],
        ['log10', 'x', 'Base-10 logarithm.'],
        ['pow', 'x, y', 'Raises x to the power y.'],
        ['frexp', 'x', 'Splits x into a normalized fraction and a binary exponent.'],
        ['ldexp', 'm, e', 'Returns m multiplied by two raised to e.'],
        ['fmod', 'x, y', 'Remainder after division with truncation.'],
        ['modf', 'x', 'Splits a number into integral and fractional parts.'],
        ['random', 'm?, n?', 'Returns a pseudorandom number in the requested range.'],
        ['randomseed', 'seed', 'Seeds the pseudorandom generator.'],
    ]),
    string: functions('string', [
        ['len', 's', 'Returns the byte length of a string.'],
        ['sub', 's, i, j?', 'Extracts a substring using byte indices.'],
        ['lower', 's', 'Converts letters to lowercase.'],
        ['upper', 's', 'Converts letters to uppercase.'],
        ['reverse', 's', 'Reverses the bytes in a string.'],
        [
            'rep',
            's, n, separator?',
            'Repeats a string, optionally with a separator.',
            extensions + '#lua52',
        ],
        ['find', 's, pattern, init?, plain?', 'Finds a pattern or literal substring.'],
        ['match', 's, pattern, init?', 'Returns captured values from a pattern match.'],
        ['gmatch', 's, pattern', 'Creates an iterator over pattern matches.'],
        ['gsub', 's, pattern, replacement, n?', 'Replaces matches of a pattern.'],
        ['format', 'format, ...', 'Formats arguments using a format string.'],
        ['byte', 's, i?, j?', 'Returns numeric byte values.'],
        ['char', '...', 'Constructs a string from byte values.'],
    ]),
    table: functions('table', [
        ['insert', 'list, position?, value', 'Inserts a value into a sequence.'],
        ['remove', 'list, position?', 'Removes and returns a value from a sequence.'],
        ['concat', 'list, separator?, i?, j?', 'Joins sequence values into a string.'],
        ['sort', 'list, compare?', 'Sorts a sequence in place.'],
        ['getn', 'list', 'Returns the sequence length, equivalent to #list.'],
        ['maxn', 'list', 'Returns the largest positive numeric index, or zero.'],
        [
            'foreach',
            'list, callback',
            'Calls the callback for each key and value. Prefer pairs for new code.',
        ],
        [
            'foreachi',
            'list, callback',
            'Calls the callback for each sequence index and value. Prefer ipairs for new code.',
        ],
        [
            'move',
            'source, first, last, target, destination?',
            'Copies a range of table entries.',
            extensions + '#lua53',
        ],
    ]),
    coroutine: functions('coroutine', [
        ['create', 'fn', 'Creates a coroutine from a function.'],
        ['resume', 'co, ...', 'Resumes a suspended coroutine.'],
        ['yield', '...', 'Suspends the current coroutine.'],
        ['status', 'co', 'Returns a coroutine status.'],
        ['running', '', 'Returns the current coroutine, or nil on the main thread.'],
        [
            'isyieldable',
            '',
            'Reports whether the current coroutine can yield.',
            extensions + '#lua53',
        ],
        ['wrap', 'fn', 'Wraps a coroutine in a callable function.'],
    ]),
    os: functions('os', [
        ['clock', '', 'Reports approximate CPU time used by the program.'],
        ['time', 'date?', 'Returns a time value, optionally from a date table.'],
        ['date', 'format?, time?', 'Formats a time or returns a date table.'],
        ['difftime', 't2, t1', 'Returns the difference between two time values.'],
    ]),
};
for (const [name, description] of [
    ['pi', 'Mathematical constant pi.'],
    ['huge', 'Positive infinity.'],
]) {
    libraries.math.push({
        name: 'math.' + name,
        kind: 'variable',
        type: 'number',
        description,
        url: manual + 'math.' + name,
    });
}
const builtins = new Map(globals.map((symbol) => [symbol.name, symbol]));
for (const [name, members] of Object.entries(libraries)) {
    builtins.set(name, {
        name,
        kind: 'module',
        description: 'Lua standard ' + name + ' library.',
        members: new Map(members.map((m) => [m.name.split('.').at(-1), m])),
    });
}
builtins.get('utf8').description =
    'Catfood UTF-8 helpers for Unicode scalar values. Standard functions use byte indices; sub uses code-point indices.';
builtins.get('utf8').members.set('charpattern', {
    name: 'utf8.charpattern',
    kind: 'variable',
    type: 'string',
    description: 'Lua pattern matching a UTF-8 character in valid text.',
});
for (const [name, returns] of Object.entries({
    char: 'string',
    len: 'number|nil',
    codepoint: 'number',
    codes: 'function',
    offset: 'number|nil',
}))
    builtins.get('utf8').members.get(name).returns = returns;
builtins.get('utf8').members.get('len').returnTypes = ['number|nil', 'number|nil'];
builtins.get('utf8').members.get('codes').returnTypes = ['function', 'string', 'number'];
for (const symbol of functions('utf8', [
    [
        'valid',
        'value',
        'Returns whether a string is valid UTF-8, and the invalid byte position on failure.',
    ],
    [
        'sub',
        'value, first?, last?',
        'Returns an inclusive substring by code-point indices, with negative indices from the end.',
    ],
    ['chars', 'value', 'Returns an array of UTF-8 code-point strings.'],
    ['reverse', 'value', 'Reverses Unicode code points, not grapheme clusters.'],
    [
        'pad_left',
        'value, width, fill?',
        'Pads to a minimum code-point width using one Unicode scalar value as fill.',
    ],
    ['pad_right', 'value, width, fill?', 'Pads on the right to a minimum code-point width.'],
    ['center', 'value, width, fill?', 'Centers a string in a minimum code-point width.'],
    [
        'truncate',
        'value, width, suffix?',
        'Truncates to a maximum code-point width, including a suffix (default ellipsis).',
    ],
])) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns = name === 'valid' ? 'boolean' : name === 'chars' ? 'table' : 'string';
    if (name === 'valid') symbol.returnTypes = ['boolean', 'number|nil'];
    if (name === 'chars')
        symbol.returnShape = {
            type: 'table',
            kind: 'table',
            element: { type: 'string', kind: 'variable' },
        };
    builtins.get('utf8').members.set(name, symbol);
}
builtins.set('_VERSION', {
    name: '_VERSION',
    kind: 'variable',
    type: 'string',
    description: 'The Lua version identifier.',
});
const minecraftFunctions = functions('mc', [
    [
        'item_icon',
        'slot, options?',
        'Captures a copied game stack as an owned image handle for existing image drawing. Source inventory (default), armor or container; size 16..128 (default 32); overlays and glint default true. Returns image or nil,reason for empty/no_player/quotas. Managed Execute; 64 retained icons and 32 requests/sec per run. Includes mod item rendering and current resource-pack textures. Snapshot, API 77.',
    ],
    [
        'raycast',
        'from, to, options?',
        'Traces block collision shapes between {x,y,z} points, up to 96 blocks. Returns hit,status; status is hit, miss, unloaded or no_world. Hit contains x,y,z,face,hit_position,distance. Optional stop_on_liquid and ignore_non_collidable booleans default false. Checks the loaded bounding area with a one-block margin; never treats unloaded terrain as a clear path. API 76.',
    ],
    [
        'settings',
        '',
        'Copies configured fov, gamma, gui_scale, language, force_unicode_font, hide_gui and perspective (0/1/2). Available at menus; nil before settings exist. API 75.',
    ],
    [
        'translate',
        'key, ...',
        'Formats a game/resource-pack/mod translation in the current language; nil for an unknown key or missing language resources. Up to 16 string/finite-number/Boolean arguments; bounded text and formatting widths. API 75.',
    ],
    ['in_world', '', 'Returns true when a local player is available.'],
    [
        'scoreboard',
        '',
        'Copies objectives, sorted scores, teams, display slots and the vanilla sidebar in one client task. Includes team formatting/colors and members; nil without a player/world/board. Bounds: 128 objectives, 128 teams, 4096 scores/members total. API 64.',
    ],
    [
        'recipes',
        'output?, limit?, offset?',
        'Copies registered crafting recipes and returns rows,total. Optional exact namespaced output filter; default page 64, maximum 128. Includes vanilla and Forge ore layouts/options, wildcard metadata and copied outputs; custom/dynamic recipes report supported=false. Available at menus. API 66.',
    ],
    [
        'tab_list',
        '',
        'Copies the current network roster, including players outside loaded chunks: uuid, name, optional formatted display_name, ping, optional game_mode and game_mode_id. Sorted by UUID; nil without a world connection, empty array for an empty roster. Up to 4096 entries. API 65.',
    ],
    [
        'server',
        '',
        'Copies active connection metadata: singleplayer, optional address, name and server brand. Address/name are absent in singleplayer; nil without a world connection. API 65.',
    ],
    [
        'game_focused',
        '',
        "Returns Minecraft's gameplay input-focus flag, including at menus. This is not the operating system foreground-window state. Requires API 18.",
    ],
    [
        'screen_open',
        '',
        'Returns whether Minecraft has an open GUI screen, including menus, chat and inventory. Requires API 18.',
    ],
    [
        'key_down',
        'key',
        'Reads a held uppercase LWJGL key such as F6 or A. Returns false without a player, without gameplay focus, or while a screen is open. Requires API 18.',
    ],
    [
        'effects',
        '',
        'Returns copied active potion effects sorted by ID, or nil without a player/world. Each record has id, unlocalized name, amplifier, level, duration in ticks, ambient and particles. Requires API 19.',
    ],
    [
        'effect',
        'id',
        'Returns the copied active effect with this nonnegative integer ID, or nil when inactive or without a player/world. Requires API 19.',
    ],
    [
        'paused',
        '',
        "Returns Minecraft's game-paused state. An open screen does not always pause the game. Available at menus. Requires API 20.",
    ],
    [
        'singleplayer',
        '',
        'Returns whether an integrated singleplayer server is running, including a world opened to LAN. Available at menus. Requires API 20.',
    ],
    [
        'daytime',
        '',
        "Returns the world provider's daytime state, or nil without a player/world. Requires API 20.",
    ],
    [
        'difficulty',
        '',
        'Returns world difficulty id (0 peaceful, 1 easy, 2 normal, 3 hard) and lowercase name, or nil without a player/world. Requires API 20.',
    ],
    [
        'target_entity',
        '',
        "Copies Minecraft's current crosshair entity hit: id, Unicode name, position, distance, bounds and exact hit_position. API 65 adds hit_position. Includes players and nonliving entities. Returns nil on no entity hit, a dead/stale target, or without a player/world. API 57 caches canonical mappings and rejects player/world/hit/target changes during callbacks. Introduced in API 21.",
    ],
    [
        'hud_message',
        'message',
        'Displays local text above the hotbar for 60 GUI ticks. Accepts one line of up to 256 UTF-16 code units; an empty string clears it. Requires a player/world and API 22.',
    ],
    [
        'container',
        '',
        'Returns a copied active container with window_id and slots. Every slot has its actual container slot number and an optional item record, including empty slots. Returns nil without a player/world or active container. Requires API 23.',
    ],
    [
        'world',
        '',
        'Returns one client-thread snapshot with time, total_time, raining, thundering, daytime and difficulty (id/name). Returns nil without a player/world. Requires API 24.',
    ],
    [
        'players',
        'distance?',
        'Returns up to 128 nearest other loaded players with UUID, id, name, position, distance, health, max_health and bounds. Radius defaults to 64 and must be greater than 0 and at most 128. Returns nil without a player/world. Requires API 25.',
    ],
    [
        'nearest_player',
        'distance?',
        'Returns the nearest other loaded-player snapshot, or nil if none are in range or no player/world exists. Requires API 25.',
    ],
    [
        'mouse_down',
        'button',
        'Reads a held LWJGL mouse button (0 left, 1 right, 2 middle; valid range 0 to 15). Returns false without a player, without gameplay focus or while a screen is open. Requires API 26.',
    ],
    [
        'window_focused',
        '',
        "Returns whether Minecraft's Windows game window is in the foreground. Available at menus and separate from Minecraft's gameplay input-focus flag. Requires API 27.",
    ],
    [
        'window',
        '',
        'Returns Minecraft display-pixel width/height, fullscreen and Windows-focused flags. Available at menus; startup dimensions may be zero. Requires API 28.',
    ],
    [
        'client',
        '',
        'Returns fps, paused, singleplayer, game_focused, screen_open and window. API 44 copies the Java fields in one client task, including at menus; OS focus is sampled after the task. Stalled tasks and failed mappings raise errors.',
    ],
    [
        'swing_hand',
        '',
        "Runs Minecraft's normal hand-swing action on the client thread. Requires a player/world. Requires API 29.",
    ],
    [
        'set_sprinting',
        'enabled',
        'Sets the player sprint state on the client thread. Requires a boolean and player/world; normal movement input can change it again. Requires API 29.',
    ],
    [
        'set_rotation',
        'yaw, pitch',
        'Sets the local view through normal Entity rotation on the client thread. Finite yaw wraps to [-180,180); pitch must be from -90 to 90. Updates previous angles to prevent old-frame interpolation. Requires stable player/world; normal input can change the view again. Returns nil. Requires API 45.',
    ],
    [
        'click_slot',
        'window_id, slot, button?, action?',
        'Clicks a slot in the active container. Action defaults to "pickup"; API 55 adds "drop" (button 0 one item, 1 stack; requires an empty cursor) and "collect" (collect matching stacks onto the cursor; 0 forward, 1 reverse). Button defaults to 0. Window ID 0 to 127, slot 0 to 32767. Uses normal controller rules and rejects changed containers. Returns nil after dispatch. Introduced in API 30.',
    ],
    [
        'click_gui',
        'x, y, button?',
        'Dispatches normal GUI press/release handlers in scaled screen coordinates on the client thread, including at menus. Integer x/y 0 to 32768, button 0 to 15 (default left/0). Returns false with no screen or outside its bounds; true reports dispatch. Rejects a changed/resized screen before acting. Requires API 53.',
    ],
    [
        'type_gui',
        'text, key?',
        'Dispatches Unicode text and an optional trailing uppercase LWJGL control-key event through the captured GUI keyTyped handler. Returns the dispatched UTF-16 text units plus key event count, or 0 without a GUI. Text limit 256 UTF-16 units; ASCII controls are rejected. Stops if the screen changes before another event. Does not set held-key state. Requires API 54.',
    ],
    [
        'quick_move',
        'window_id, slot',
        "Shift-clicks a slot through Minecraft's normal container logic. Requires a matching active window and valid slot. Requires API 30.",
    ],
    [
        'swap_hotbar',
        'window_id, slot, hotbar',
        'Swaps a container slot with hotbar index 0 to 8 through the normal controller. Requires a matching active window. Requires API 30.',
    ],
    [
        'close_container',
        'window_id',
        'Closes the matching active container screen on the client thread. Rejects changed screens/containers and a carried cursor item. Requires API 32.',
    ],
    [
        'use_item',
        '',
        "Uses the held stack through Minecraft's normal controller on the client thread. Returns the controller result (stack replacement/change), not a server acknowledgement. Requires API 33.",
    ],
    [
        'interact_block',
        '',
        'Right-clicks the current crosshair block through the normal controller. Rejects changed held items/targets, requires normal reach and loaded terrain. Returns the controller result, or false without a block target. Requires API 33.',
    ],
    [
        'screen',
        'include_buttons?',
        'Copies the current screen class_name and optional container window_id on the client thread, or nil with no screen. Class names depend on the client namespace. API 51 adds scaled GUI width/height, separate from mc.window display pixels; zero is valid during initialization. API 52 optional boolean true adds up to 256 copied standard buttons: id, x/y, width/height, optional label, enabled and visible. Default skips buttons. Available at menus. Requires API 33.',
    ],
    [
        'draw',
        'commands',
        'Replaces the script overlay with up to 128 display-pixel commands. Text supports font="minecraft" and shadow=true (API 78), with 16 game-font labels/frame and cached rasters. Types: line, box, text; API 59 adds circle, rounded_rect, progress, polygon, arc and image, opacity 0 to 1, and text size 8 to 128. Colors #RRGGBB, stroke width 1 to 8. Text align left/center/right. Managed Execute only; refresh before 300 ms. Returns command count.',
    ],
    [
        'clear_draw',
        '',
        'Clears the script drawing overlay. Stop also destroys it. Separate from mob ESP. Requires API 33.',
    ],
    [
        'measure_text',
        'text, size_or_options?',
        'Measures a single line in display pixels, returning width,height. System font by default; numeric size or {font="minecraft",size=...,shadow=true}. Minecraft metrics include style/shadow padding and use current game resources. Size 8 to 128. Font options added in API 78; introduced in API 59.',
    ],
    [
        'wrap_text',
        'text, width, size_or_options?',
        'Wraps up to 256 Unicode characters into lines by measured width. Preserves LF line breaks; a glyph wider than width occupies its own line. Options support font="minecraft", size and shadow, preserving/carrying game formatting across lines (API 78). Introduced in API 59.',
    ],
    [
        'truncate_text',
        'text, width, size_or_options?',
        'Fits a single line to measured width, appending an ellipsis when shortened. Returns an empty string when the ellipsis cannot fit. Options support font="minecraft", size and shadow, retaining whole formatting codes (API 78). Introduced in API 59.',
    ],
    [
        'load_image',
        'bytes',
        'Decodes supplied PNG, JPEG or BMP bytes. Returns an owned image with width,height and close(), or nil,error. Maximum 1 MiB encoded, 2048 per dimension, 1 megapixel and eight live images including pending frames. Managed Execute only. API 59.',
    ],
    [
        'drop_item',
        'all?',
        'Requests a normal drop from the held hotbar slot on the client thread; false/nil drops one item, true requests the whole stack. Returns false for an empty/zero-count held stack, true after the player drop call; inventory changes follow normal server updates. Requires stable player/world/inventory/held context and no GUI. Requires API 43.',
    ],
    [
        'attack_entity',
        '',
        'Swings the hand and calls the normal controller attack for the captured crosshair entity on the client thread. Uses the same target, world, held-item and 3/6-block bounds checks as interact_entity. Returns false without a valid reachable target, true after the controller call; changed context, screens and failed mappings raise errors. Requires API 42.',
    ],
    [
        'block_entities',
        'distance?',
        'Returns up to 128 nearest active loaded block entities with x/y/z, distance, class_name and optional actual type_id. Radius defaults to 64 and must be greater than zero and at most 128. Distances use block centers; ties sort by x/y/z. Scans at most 65536 loaded entries, skips duplicates/stale entries and copies no NBT. Returns nil without a world. Requires API 41.',
    ],
    [
        'block_entity',
        'x, y, z, include_nbt?',
        'Copies a loaded block entity with coordinates, class_name and optional actual registered type_id. A true include_nbt copies its client-side serialization as typed nbt; default false skips serialization. Returns nil for no world, unloaded terrain or missing/stale tiles. Uses mc.block coordinate bounds. Requires API 40.',
    ],
    [
        'item_nbt',
        'source?, slot?',
        'Copies the stack tag compound as a typed NBT tree. Sources: held (default), inventory, armor or cursor; slots required only for inventory/armor. Long values remain decimal strings. Returns nil for no item/tag/world. Requires API 34.',
    ],
    [
        'inventory_snapshot',
        '',
        'Copies inventory, armor, selected_slot, held_item and cursor_item in one client task. Occupied slot records use zero-based slot fields. Returns nil without a player; a stable absent world is supported. Requires API 35.',
    ],
    [
        'container_nbt',
        'window_id, slot',
        'Copies typed NBT from an actual slot number in the matching active container. Rejects changed containers, wrong windows, missing/duplicate slot IDs and oversized NBT. Returns nil for empty items/tags or no world/container. Requires API 35.',
    ],
    [
        'stop_using_item',
        '',
        'Releases item use through the normal controller on the client thread, including its normal server notification. Allowed while a GUI is open. Requires API 35.',
    ],
    [
        'interact_entity',
        '',
        'Interacts with the captured crosshair entity through the normal controller. Rejects changed targets/items and open screens; checks world, alive state and normal 3/6-block reach to its bounds. Returns the controller result or false without a valid target. API 49 tries hit-position interaction first; only a declined hit uses generic interaction after rechecking context. Requires API 35.',
    ],
    [
        'open_inventory',
        '',
        'Opens the normal player inventory GUI on the client thread. Requires a player/world and no existing screen. Does not open a mounted or custom mod inventory. Requires API 35.',
    ],
    [
        'project',
        'objects, kind?',
        'Projects up to 128 world-space records using one snapshot of the latest render camera. Kind point (default, API 36) takes x/y/z and returns points with visible plus optional x/y/depth. Kind box (API 38) takes min_x/min_y/min_z/max_x/max_y/max_z and returns clipped boxes with visible plus optional x/y/width/height. Returns nil without a world or ready camera. Coordinates are display pixels.',
    ],
    [
        'cursor_item',
        '',
        'Copies the stack carried by the inventory cursor, with the same item fields as held_item. Returns nil when empty or without a player/world. Requires API 31.',
    ],
    ['player_name', '', 'Returns the local player name, or nil at the menu.'],
    ['player_uuid', '', 'Returns the local player UUID as a canonical string, or nil at the menu.'],
    ['position', '', 'Returns a table with x, y, z coordinates, or nil at the menu.'],
    [
        'block_position',
        '',
        'Returns the player position floored to integer x, y, z block coordinates, or nil at the menu.',
    ],
    [
        'block',
        'x, y, z, include_properties?',
        'Copies loaded block coordinates, id, metadata, unlocalized name and registry_name in one client task. Optional boolean true adds a properties map of game-serialized strings (API 47), including modded states. Returns nil without a world or for unloaded terrain.',
    ],
    [
        'blocks',
        'positions, include_properties?',
        'Copies a dense array of at most 128 {x,y,z} positions in one client task, preserving order and duplicates. Each result is the usual mc.block record or false for an unloaded position; air remains a normal record. Optional boolean true adds stored properties through the same copier. Returns nil without a player/world and an empty array for empty input in a world. Uses mc.block coordinate bounds. Requires API 56.',
    ],
    [
        'target_block',
        'distance?',
        'Ray traces blocks on the client thread and returns hit x, y, z coordinates, face and exact hit_position (API 65). Distance defaults to 5 and must be greater than 0 and at most 128; returns nil on a miss or without a world.',
    ],
    ['health', '', 'Returns health points (20 is normally full health), or nil at the menu.'],
    ['max_health', '', 'Returns maximum health points including modifiers, or nil at the menu.'],
    ['eye_height', '', 'Returns eye height above the player position, or nil at the menu.'],
    [
        'eye_position',
        '',
        'Returns x, y, z eye coordinates from separate position and eye-height reads, or nil at the menu.',
    ],
    [
        'look_direction',
        '',
        'Returns a unit x, y, z direction from yaw and pitch, or nil at the menu.',
    ],
    ['alive', '', 'Returns whether the local player is alive, or nil at the menu.'],
    ['in_water', '', 'Returns whether the player is in water, or nil at the menu.'],
    ['in_lava', '', 'Returns whether the player is in lava, or nil at the menu.'],
    ['burning', '', 'Returns whether the player is burning, or nil at the menu.'],
    ['ticks_existed', '', 'Returns player entity age in game ticks, or nil at the menu.'],
    [
        'hurt_time',
        '',
        'Returns the remaining hurt animation timer in game ticks, or nil at the menu.',
    ],
    ['rotation', '', 'Returns yaw and pitch in degrees, or nil at the menu.'],
    ['velocity', '', 'Returns x, y, z motion in blocks per game tick, or nil at the menu.'],
    ['on_ground', '', 'Returns whether the player is on the ground, or nil at the menu.'],
    ['food_level', '', 'Returns food points (0 to 20), or nil at the menu.'],
    [
        'saturation',
        '',
        'Returns food saturation points, or nil without a player. Requires runtime API 11.',
    ],
    [
        'fall_distance',
        '',
        'Returns accumulated fall distance in blocks, or nil without a player. Requires API 12.',
    ],
    [
        'air',
        '',
        'Returns the player air counter (normally 300 at full air; may be negative while drowning), or nil without a player. Requires API 12.',
    ],
    [
        'creative',
        '',
        'Returns the creative-mode capability flag, or nil without a player. Requires API 12.',
    ],
    [
        'flying',
        '',
        'Returns whether the player flight capability is active, or nil without a player. Does not mean merely airborne. Requires API 12.',
    ],
    [
        'allow_flying',
        '',
        'Returns whether the player is permitted to fly, or nil without a player. Requires API 12.',
    ],
    [
        'absorption',
        '',
        'Returns absorption health points, or nil without a player. This is separate from health and max_health. Requires API 14.',
    ],
    [
        'using_item',
        '',
        'Returns whether the player is actively using an item, or nil without a player. Requires API 14.',
    ],
    [
        'item_use_ticks',
        '',
        'Returns elapsed ticks in the current item-use action, or nil without a player. Returns zero when idle. Requires API 14.',
    ],
    [
        'item_use_remaining',
        '',
        'Returns remaining ticks in the current item-use action, or nil without a player. Returns zero when idle. Requires API 14.',
    ],
    [
        'sleeping',
        '',
        'Returns whether the player is sleeping, or nil without a player. Requires API 14.',
    ],
    ['selected_slot', '', 'Returns the selected hotbar index (0 to 8), or nil at the menu.'],
    [
        'select_slot',
        'slot',
        'Selects hotbar slot 0 to 8 on the client thread. Requires a player; the normal client update synchronizes it with the server.',
    ],
    [
        'local_message',
        'message',
        'Displays text in local Minecraft chat on the client thread. Requires a player; accepts up to 4096 UTF-16 characters.',
    ],
    [
        'held_item',
        '',
        'Returns item name, count and damage, or nil for an empty hand or at the menu. API 13 adds max_stack, max_damage, damageable and optional durability.',
    ],
    [
        'inventory_slot',
        'slot',
        'Reads inventory slot 0 to 35. Returns an item table or nil for an empty slot or at the menu.',
    ],
    [
        'armor_slot',
        'slot',
        'Reads equipped armor: 0 boots, 1 leggings, 2 chestplate, 3 helmet. Returns item details including durability, or nil when empty or without a player. Requires API 13.',
    ],
    [
        'mob_esp',
        'distance?',
        'Updates script-owned mob boxes and distance labels; distance must be greater than zero and at most 128 blocks (default 64). Returns projected mob count. Requires managed Execute and API 15; refresh with a timer.',
    ],
    [
        'clear_esp',
        '',
        'Removes the script mob overlay. Stop and runtime replacement also remove it. Requires API 15.',
    ],
    [
        'mobs',
        'distance?',
        'Returns up to 128 nearby living-mob snapshots sorted by distance, including offscreen mobs. Radius defaults to 64 and must be greater than zero and at most 128. Returns nil without a world. Requires API 16.',
    ],
    [
        'nearest_mob',
        'distance?',
        'Returns the nearest living mob snapshot, or nil when no mob is in range or no world exists. Requires API 16.',
    ],
    [
        'biome',
        'x, y, z',
        'Returns biome id, name, base temperature and rainfall for a loaded block position, or nil without a world/unloaded chunk. API 50 copies all result fields inside the client task with cached canonical mappings and context checks. Requires API 17.',
    ],
    [
        'light',
        'x, y, z',
        'Returns combined neighbor-aware light level (0–15) for a loaded block position, or nil without a world/unloaded chunk. API 50 copies all result fields inside the client task with cached canonical mappings and context checks. Requires API 17.',
    ],
    [
        'inventory',
        '',
        'Lists occupied slots with slot, name, count, damage and stack/durability details (API 13). Returns nil at the menu.',
    ],
    [
        'player',
        '',
        'Returns local player movement, health, held item and experience fields, or nil at the menu. API 37 copies all fields in one client-thread task and rejects player/world changes or a stalled client.',
    ],
    [
        'dimension',
        '',
        'Returns the dimension ID (-1 Nether, 0 Overworld, 1 End), or nil at the menu.',
    ],
    ['sprinting', '', 'Returns whether the player is sprinting, or nil at the menu.'],
    ['sneaking', '', 'Returns whether the player is sneaking, or nil at the menu.'],
    [
        'armor',
        '',
        'Returns total armor points, or nil at the menu. Zero means no armor protection.',
    ],
    [
        'experience',
        '',
        'Returns a table with level, total XP counter, and progress toward the next level (0 to 1), or nil at the menu.',
    ],
    [
        'world_time',
        '',
        'Returns the current world clock in ticks, or nil at the menu. Use % 24000 for time of day.',
    ],
    [
        'world_total_time',
        '',
        'Returns total elapsed world ticks, or nil without a player or world. Requires runtime API 11.',
    ],
    [
        'raining',
        '',
        'Returns global rain status, or nil without a player or world. This is not biome-specific precipitation. Requires runtime API 11.',
    ],
    [
        'thundering',
        '',
        'Returns global thunder status, or nil without a player or world. Requires runtime API 11.',
    ],
    [
        'fps',
        '',
        'Returns the client FPS counter, including at the menu. May be zero during startup.',
    ],
    ['chat', 'message', 'Sends a chat message through the connected client. Requires a player.'],
]);
for (const symbol of minecraftFunctions) delete symbol.url;
builtins.set('mc', {
    name: 'mc',
    kind: 'module',
    description: 'Catfood Minecraft 1.8.9 API. Requires a connected game runtime.',
    members: new Map(minecraftFunctions.map((s) => [s.name.split('.').at(-1), s])),
});
builtins.get('mc').members.get('in_world').returns = 'boolean';
for (const [name, result] of [
    ['measure_text', 'number'],
    ['wrap_text', 'table'],
    ['truncate_text', 'string'],
    ['load_image', 'userdata|nil'],
])
    builtins.get('mc').members.get(name).returns = result;
builtins.get('mc').members.get('measure_text').returnTypes = ['number', 'number'];
const tableShape = (fields) => ({
    type: 'table',
    kind: 'table',
    members: new Map(
        Object.entries(fields).map(([name, value]) => [
            name,
            typeof value === 'string'
                ? { name, kind: 'variable', type: value }
                : { name, kind: 'variable', ...value },
        ]),
    ),
});
builtins.get('mc').members.get('load_image').returnShape = {
    ...tableShape({
        width: 'number',
        height: 'number',
        close: {
            kind: 'function',
            params: [],
            returns: 'nil',
            description: 'Releases this image handle; submitted frames retain their own reference.',
        },
    }),
    type: 'userdata',
};
builtins.get('mc').members.get('settings').returns = 'table|nil';
builtins.get('mc').members.get('settings').returnShape = tableShape({
    fov: 'number',
    gamma: 'number',
    gui_scale: 'number',
    language: 'string',
    force_unicode_font: 'boolean',
    hide_gui: 'boolean',
    perspective: 'number',
});
builtins.get('mc').members.get('translate').returns = 'string|nil';
builtins.get('mc').members.get('item_icon').returns = 'userdata|nil';
builtins.get('mc').members.get('item_icon').returnTypes = ['userdata|nil', 'string|nil'];
builtins.get('mc').members.get('item_icon').returnShape = builtins
    .get('mc')
    .members.get('load_image').returnShape;
const pointShape = tableShape({ x: 'number', y: 'number', z: 'number' });
const windowShape = tableShape({
    width: 'number',
    height: 'number',
    fullscreen: 'boolean',
    focused: 'boolean',
});
for (const name of ['window', 'client']) builtins.get('mc').members.get(name).returns = 'table';
builtins.get('mc').members.get('window').returnShape = windowShape;
builtins.get('mc').members.get('client').returnShape = tableShape({
    fps: 'number',
    paused: 'boolean',
    singleplayer: 'boolean',
    game_focused: 'boolean',
    screen_open: 'boolean',
    window: windowShape,
});
builtins.get('mc').members.get('raycast').returns = 'table|nil';
builtins.get('mc').members.get('raycast').returnTypes = ['table|nil', 'string'];
builtins.get('mc').members.get('raycast').returnShape = tableShape({
    x: 'number',
    y: 'number',
    z: 'number',
    face: 'string',
    hit_position: pointShape,
    distance: 'number',
});
const rotationShape = tableShape({ yaw: 'number', pitch: 'number' });
builtins.get('mc').members.get('block_entities').returns = 'table|nil';
builtins.get('mc').members.get('block_entities').returnShape = {
    type: 'table',
    kind: 'table',
    element: tableShape({
        x: 'number',
        y: 'number',
        z: 'number',
        distance: 'number',
        class_name: 'string',
        type_id: 'string|nil',
    }),
};
builtins.get('mc').members.get('block_entity').returns = 'table|nil';
builtins.get('mc').members.get('block_entity').returnShape = tableShape({
    x: 'number',
    y: 'number',
    z: 'number',
    type_id: 'string|nil',
    class_name: 'string',
    nbt: { ...tableShape({ type: 'string', value: 'any' }), type: 'table|nil' },
});
builtins.get('mc').members.get('item_nbt').returns = 'table|nil';
builtins.get('mc').members.get('item_nbt').returnShape = tableShape({
    type: 'string',
    value: 'any',
});
builtins.get('mc').members.get('project').returns = 'table|nil';
builtins.get('mc').members.get('project').returnShape = tableShape({
    width: 'number',
    height: 'number',
    points: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            visible: 'boolean',
            x: 'number|nil',
            y: 'number|nil',
            depth: 'number|nil',
        }),
    },
    boxes: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            visible: 'boolean',
            x: 'number|nil',
            y: 'number|nil',
            width: 'number|nil',
            height: 'number|nil',
        }),
    },
});
const itemShape = tableShape({
    id: 'number',
    registry_name: 'string',
    name: 'string',
    count: 'number',
    damage: 'number',
    max_stack: 'number',
    max_damage: 'number',
    damageable: 'boolean',
    durability: 'number|nil',
});
builtins.get('mc').members.get('draw').returns = 'number';
builtins.get('mc').members.get('clear_draw').returns = 'nil';
for (const name of ['use_item', 'interact_block'])
    builtins.get('mc').members.get(name).returns = 'boolean';
builtins.get('mc').members.get('screen').returns = 'table|nil';
const guiButtonShape = tableShape({
    id: 'number',
    x: 'number',
    y: 'number',
    width: 'number',
    height: 'number',
    label: 'string|nil',
    enabled: 'boolean',
    visible: 'boolean',
});
builtins.get('mc').members.get('screen').returnShape = tableShape({
    class_name: 'string',
    window_id: 'number|nil',
    width: 'number',
    height: 'number',
    buttons: { type: 'table|nil', kind: 'table', element: guiButtonShape },
});
builtins.get('mc').members.get('inventory_snapshot').returns = 'table|nil';
const slottedItemShape = {
    ...itemShape,
    members: new Map([
        ...itemShape.members,
        ['slot', { name: 'slot', kind: 'variable', type: 'number' }],
    ]),
};
builtins.get('mc').members.get('inventory_snapshot').returnShape = tableShape({
    selected_slot: 'number',
    inventory: { type: 'table', kind: 'table', element: slottedItemShape },
    armor: { type: 'table', kind: 'table', element: slottedItemShape },
    held_item: itemShape,
    cursor_item: itemShape,
});
builtins.get('mc').members.get('container_nbt').returns = 'table|nil';
builtins.get('mc').members.get('container_nbt').returnShape = tableShape({
    type: 'string',
    value: 'any',
});
for (const name of ['stop_using_item', 'open_inventory'])
    builtins.get('mc').members.get(name).returns = 'nil';
builtins.get('mc').members.get('interact_entity').returns = 'boolean';
builtins.get('mc').members.get('attack_entity').returns = 'boolean';
builtins.get('mc').members.get('drop_item').returns = 'boolean';
builtins.get('mc').members.get('click_gui').returns = 'boolean';
builtins.get('mc').members.get('type_gui').returns = 'number';
builtins.get('mc').members.get('cursor_item').returns = 'table|nil';
builtins.get('mc').members.get('cursor_item').returnShape = itemShape;
builtins.get('mc').members.get('container').returns = 'table|nil';
builtins.get('mc').members.get('container').returnShape = tableShape({
    window_id: 'number',
    slots: {
        type: 'table',
        kind: 'table',
        element: tableShape({ slot: 'number', item: itemShape }),
    },
});
const xpShape = tableShape({ level: 'number', total: 'number', progress: 'number' });
builtins.get('mc').members.get('world').returns = 'table|nil';
builtins.get('mc').members.get('world').returnShape = tableShape({
    time: 'number',
    total_time: 'number',
    raining: 'boolean',
    thundering: 'boolean',
    daytime: 'boolean',
    difficulty: tableShape({ id: 'number', name: 'string' }),
});
const scoreEntryShape = tableShape({
    name: 'string',
    value: 'number',
    text: 'string',
    team: 'string|nil',
});
const scoreArrayShape = { type: 'table', kind: 'table', element: scoreEntryShape };
const scoreboardShape = tableShape({
    objectives: {
        type: 'table',
        kind: 'table',
        element: tableShape({ name: 'string', display_name: 'string', scores: scoreArrayShape }),
    },
    teams: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            name: 'string',
            display_name: 'string',
            prefix: 'string',
            suffix: 'string',
            color: 'string',
            color_index: 'number',
            friendly_fire: 'boolean',
            see_invisible: 'boolean',
            members: {
                type: 'table',
                kind: 'table',
                element: { type: 'string', kind: 'variable' },
            },
        }),
    },
    displays: {
        type: 'table',
        kind: 'table',
        element: tableShape({ slot: 'number', objective: 'string' }),
    },
    sidebar: tableShape({
        slot: 'number',
        objective: 'string',
        title: 'string',
        lines: scoreArrayShape,
    }),
});
scoreboardShape.members.get('sidebar').type = 'table|nil';
builtins.get('mc').members.get('scoreboard').returnShape = scoreboardShape;
builtins.get('mc').members.get('scoreboard').returns = 'table|nil';
const recipeOptionShape = tableShape({
    registry_name: 'string',
    id: 'number',
    damage: 'number',
    wildcard: 'boolean',
});
const recipeIngredientShape = tableShape({
    slot: 'number',
    count: 'number',
    options: { type: 'table', kind: 'table', element: recipeOptionShape },
});
const recipeShape = tableShape({
    index: 'number',
    class_name: 'string',
    kind: 'string',
    supported: 'boolean',
    reason: 'string|nil',
    output: itemShape,
    width: 'number|nil',
    height: 'number|nil',
    mirrored: 'boolean|nil',
    ingredients: { type: 'table', kind: 'table', element: recipeIngredientShape },
});
recipeShape.members.get('output').type = 'table|nil';
recipeShape.members.get('ingredients').type = 'table|nil';
builtins.get('mc').members.get('recipes').returns = 'table';
builtins.get('mc').members.get('recipes').returnShape = {
    type: 'table',
    kind: 'table',
    element: recipeShape,
};
builtins.get('mc').members.get('recipes').returnTypes = ['table', 'number'];

for (const [name, shape] of Object.entries({
    tab_list: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            uuid: 'string',
            name: 'string',
            display_name: 'string|nil',
            ping: 'number',
            game_mode: 'string|nil',
            game_mode_id: 'number|nil',
        }),
    },
    server: tableShape({
        singleplayer: 'boolean',
        address: 'string|nil',
        name: 'string|nil',
        brand: 'string|nil',
    }),
})) {
    builtins.get('mc').members.get(name).returns = 'table|nil';
    builtins.get('mc').members.get(name).returnShape = shape;
}
const blockShape = tableShape({
    x: 'number',
    y: 'number',
    z: 'number',
    id: 'number',
    metadata: 'number',
    name: 'string',
    registry_name: 'string',
    properties: { type: 'table|nil', kind: 'table', element: { type: 'string', kind: 'variable' } },
});
builtins.get('mc').members.get('blocks').returns = 'table|nil';
builtins.get('mc').members.get('blocks').returnShape = {
    type: 'table',
    kind: 'table',
    element: blockShape,
};
const mobShape = tableShape({
    id: 'number',
    name: 'string',
    type_name: 'string|nil',
    class_name: 'string',
    position: pointShape,
    distance: 'number',
    health: 'number',
    max_health: 'number',
    bounds: tableShape({
        min_x: 'number',
        min_y: 'number',
        min_z: 'number',
        max_x: 'number',
        max_y: 'number',
        max_z: 'number',
    }),
});
const nearbyPlayerShape = {
    ...mobShape,
    members: new Map([
        ...mobShape.members,
        ['uuid', { name: 'uuid', kind: 'variable', type: 'string' }],
    ]),
};
for (const name of ['players', 'nearest_player'])
    builtins.get('mc').members.get(name).returns = 'table|nil';
builtins.get('mc').members.get('players').returnShape = {
    type: 'table',
    kind: 'table',
    element: nearbyPlayerShape,
};
builtins.get('mc').members.get('nearest_player').returnShape = nearbyPlayerShape;
builtins.get('mc').members.get('target_entity').returns = 'table|nil';
builtins.get('mc').members.get('target_entity').returnShape = tableShape({
    id: 'number',
    name: 'string',
    type_name: 'string|nil',
    class_name: 'string',
    position: pointShape,
    hit_position: pointShape,
    distance: 'number',
    bounds: mobShape.members.get('bounds'),
});
const effectShape = tableShape({
    id: 'number',
    name: 'string',
    amplifier: 'number',
    level: 'number',
    duration: 'number',
    ambient: 'boolean',
    particles: 'boolean',
});
builtins.get('mc').members.get('difficulty').returns = 'table|nil';
builtins.get('mc').members.get('difficulty').returnShape = tableShape({
    id: 'number',
    name: 'string',
});
builtins.get('mc').members.get('daytime').returns = 'boolean|nil';
for (const name of ['paused', 'singleplayer'])
    builtins.get('mc').members.get(name).returns = 'boolean';
for (const name of ['effects', 'effect'])
    builtins.get('mc').members.get(name).returns = 'table|nil';
builtins.get('mc').members.get('effects').returnShape = {
    type: 'table',
    kind: 'table',
    element: effectShape,
};
builtins.get('mc').members.get('effect').returnShape = effectShape;
builtins.get('mc').members.get('biome').returns = 'table|nil';
builtins.get('mc').members.get('biome').returnShape = tableShape({
    id: 'number',
    name: 'string',
    temperature: 'number',
    rainfall: 'number',
});
builtins.get('mc').members.get('light').returns = 'number|nil';
builtins.get('mc').members.get('mobs').returns = 'table|nil';
builtins.get('mc').members.get('mobs').returnShape = {
    type: 'table',
    kind: 'table',
    element: mobShape,
};
builtins.get('mc').members.get('nearest_mob').returns = 'table|nil';
builtins.get('mc').members.get('nearest_mob').returnShape = mobShape;
const playerShape = tableShape({
    name: 'string',
    uuid: 'string',
    position: pointShape,
    rotation: rotationShape,
    velocity: pointShape,
    health: 'number',
    max_health: 'number',
    eye_height: 'number',
    alive: 'boolean',
    in_water: 'boolean',
    in_lava: 'boolean',
    burning: 'boolean',
    ticks_existed: 'number',
    hurt_time: 'number',
    food_level: 'number',
    saturation: 'number',
    fall_distance: 'number',
    air: 'number',
    creative: 'boolean',
    flying: 'boolean',
    allow_flying: 'boolean',
    absorption: 'number',
    using_item: 'boolean',
    item_use_ticks: 'number',
    item_use_remaining: 'number',
    sleeping: 'boolean',
    on_ground: 'boolean',
    selected_slot: 'number',
    held_item: itemShape,
    dimension: 'number',
    sprinting: 'boolean',
    sneaking: 'boolean',
    armor: 'number',
    experience: xpShape,
});
for (const [name, shape] of Object.entries({
    position: pointShape,
    block_position: pointShape,
    target_block: tableShape({
        x: 'number',
        y: 'number',
        z: 'number',
        face: 'string',
        hit_position: pointShape,
    }),
    block: blockShape,
    eye_position: pointShape,
    look_direction: pointShape,
    velocity: pointShape,
    rotation: rotationShape,
    held_item: itemShape,
    inventory_slot: itemShape,
    armor_slot: itemShape,
    experience: xpShape,
    player: playerShape,
    inventory: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            slot: 'number',
            id: 'number',
            registry_name: 'string',
            name: 'string',
            count: 'number',
            damage: 'number',
            max_stack: 'number',
            max_damage: 'number',
            damageable: 'boolean',
            durability: 'number|nil',
        }),
    },
})) {
    const symbol = builtins.get('mc').members.get(name);
    symbol.returnShape = shape;
    symbol.returns = 'table|nil';
}
for (const [name, type] of Object.entries({
    player_name: 'string',
    player_uuid: 'string',
    health: 'number',
    max_health: 'number',
    eye_height: 'number',
    ticks_existed: 'number',
    hurt_time: 'number',
    alive: 'boolean',
    in_water: 'boolean',
    in_lava: 'boolean',
    burning: 'boolean',
    food_level: 'number',
    saturation: 'number',
    fall_distance: 'number',
    air: 'number',
    creative: 'boolean',
    flying: 'boolean',
    allow_flying: 'boolean',
    absorption: 'number',
    using_item: 'boolean',
    item_use_ticks: 'number',
    item_use_remaining: 'number',
    sleeping: 'boolean',
    selected_slot: 'number',
    dimension: 'number',
    world_time: 'number',
    world_total_time: 'number',
    raining: 'boolean',
    thundering: 'boolean',
    sprinting: 'boolean',
    sneaking: 'boolean',
    on_ground: 'boolean',
})) {
    const symbol = builtins.get('mc').members.get(name);
    symbol.returnShape = { type, kind: 'variable' };
    symbol.returns = type + '|nil';
}
builtins.get('mc').members.get('fps').returns = 'number';
for (const name of ['game_focused', 'screen_open', 'key_down'])
    builtins.get('mc').members.get(name).returns = 'boolean';
builtins.get('mc').members.get('mouse_down').returns = 'boolean';
builtins.get('mc').members.get('window_focused').returns = 'boolean';
for (const name of ['swing_hand', 'set_sprinting', 'set_rotation'])
    builtins.get('mc').members.get(name).returns = 'nil';
for (const name of ['click_slot', 'quick_move', 'swap_hotbar', 'close_container'])
    builtins.get('mc').members.get(name).returns = 'nil';
builtins.get('mc').members.get('mob_esp').returns = 'number';
const jsonMembers = functions('json', [
    [
        'encode',
        'value',
        'Encodes a Lua value as JSON. Rejects cycles, sparse arrays, non-finite numbers, and unsupported types.',
    ],
    [
        'decode',
        'text',
        'Decodes JSON into Lua values. JSON null becomes json.null; duplicate keys and invalid UTF-8 are rejected.',
    ],
    ['array', 'values?', 'Marks a table as a JSON array; useful for an empty array.'],
    [
        'pretty',
        'value, indent?',
        'Encodes JSON with sorted keys and 0–8 spaces per indentation level (default 2).',
    ],
    ['is_null', 'value', 'Tests whether a value is the json.null sentinel.'],
    ['is_array', 'value', 'Tests whether a value has valid JSON array shape.'],
    ['try_decode', 'value', 'Returns the decoded value and nil, or nil and an error message.'],
    ['clone', 'value', 'Deep-copies JSON-compatible data through encode and decode.'],
]);
for (const symbol of jsonMembers) delete symbol.url;
jsonMembers.push({
    name: 'json.null',
    kind: 'variable',
    type: 'table',
    description: 'Sentinel representing a JSON null value.',
});
builtins.set('json', {
    name: 'json',
    kind: 'module',
    description: 'Catfood JSON helpers.',
    members: new Map(jsonMembers.map((s) => [s.name.split('.').at(-1), s])),
});
builtins.get('json').members.get('encode').returns = 'string';
builtins.get('json').members.get('array').returns = 'table';
builtins.get('json').members.get('pretty').returns = 'string';
for (const name of ['is_null', 'is_array'])
    builtins.get('json').members.get(name).returns = 'boolean';
builtins.get('json').members.get('try_decode').returns = 'any|nil';
builtins.get('json').members.get('try_decode').returnTypes = ['any|nil', 'string|nil'];
builtins.get('json').members.get('clone').returns = 'any';
const textMembers = functions('text', [
    ['trim', 'value', 'Removes leading and trailing whitespace.'],
    ['starts_with', 'value, prefix', 'Tests a literal string prefix.'],
    ['ends_with', 'value, suffix', 'Tests a literal string suffix.'],
    ['remove_prefix', 'value, prefix', 'Removes one matching literal prefix, if present.'],
    ['remove_suffix', 'value, suffix', 'Removes one matching literal suffix, if present.'],
    [
        'split',
        'value, separator',
        'Splits at a non-empty literal separator, preserving empty fields.',
    ],
    ['contains', 'value, needle', 'Tests whether a string contains a literal substring.'],
    [
        'replace',
        'value, needle, replacement',
        'Replaces all non-overlapping literal occurrences. Needle must be nonempty.',
    ],
    [
        'count',
        'value, needle',
        'Counts non-overlapping literal occurrences of a nonempty substring.',
    ],
    ['lines', 'value', 'Splits LF, CRLF or CR line endings, preserving empty lines.'],
    ['is_blank', 'value', 'Tests whether the string is empty or contains only Lua whitespace.'],
    [
        'indent',
        'value, prefix?',
        'Prefixes nonempty lines, normalizing line endings to LF. Default prefix is four spaces.',
    ],
    ['dedent', 'value', 'Removes common leading spaces/tabs from nonblank lines.'],
    [
        'pad_left',
        'value, width, fill?',
        'Pads a string on the left to a minimum byte width using a single-byte fill.',
    ],
    [
        'pad_right',
        'value, width, fill?',
        'Pads a string on the right to a minimum byte width using a single-byte fill.',
    ],
    [
        'center',
        'value, width, fill?',
        'Centers a string in a minimum byte width, using a single-byte fill.',
    ],
]);
for (const symbol of textMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns = ['split', 'lines'].includes(name)
        ? 'table'
        : [
                'trim',
                'replace',
                'indent',
                'dedent',
                'pad_left',
                'pad_right',
                'center',
                'remove_prefix',
                'remove_suffix',
            ].includes(name)
          ? 'string'
          : name === 'count'
            ? 'number'
            : 'boolean';
}
builtins.set('text', {
    name: 'text',
    kind: 'module',
    description: 'Catfood text processing helpers.',
    members: new Map(textMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const arrayMembers = functions('array', [
    [
        'map',
        'values, callback',
        'Returns a new array of callback(value, index) results. Nil results are rejected.',
    ],
    [
        'filter',
        'values, callback',
        'Returns a new array of values for which callback(value, index) is truthy.',
    ],
    [
        'reduce',
        'values, callback, initial',
        'Combines values using callback(accumulator, value, index), starting with initial.',
    ],
    ['find', 'values, callback', 'Returns the first matching value and index, or nil, nil.'],
    ['index_of', 'values, target', 'Returns the first matching index using raw equality, or nil.'],
    ['reverse', 'values', 'Returns a reversed copy of an array.'],
    ['unique', 'values', 'Returns a copy with duplicate values removed in first-occurrence order.'],
    ['concat', 'left, right', 'Returns a new array containing both arrays in order.'],
    ['sorted', 'values, compare?', 'Returns a sorted copy using an optional comparison callback.'],
    [
        'slice',
        'values, first?, last?',
        'Returns an inclusive slice, with optional negative indices counted from the end.',
    ],
    [
        'partition',
        'values, callback',
        'Returns two arrays: values passing the callback and values that do not.',
    ],
    [
        'group_by',
        'values, callback',
        'Groups values by string keys returned by callback(value,index).',
    ],
    ['zip', 'left, right', 'Combines equally sized arrays into an array of pairs.'],
    ['flatten', 'values', 'Flattens exactly one level of nested arrays.'],
    [
        'flat_map',
        'values, callback',
        'Maps each value to an array and concatenates the results in order.',
    ],
    ['enumerate', 'values', 'Returns an array of {index,value} records.'],
    [
        'range',
        'first, last, step?',
        'Creates an inclusive integer sequence (default step 1), up to 65536 values.',
    ],
    [
        'repeat_value',
        'value, count',
        'Creates an array containing the supplied nonnil value up to 65536 times.',
    ],
    [
        'any',
        'values, callback',
        'Returns true if any callback result is truthy. Empty arrays return false.',
    ],
    [
        'all',
        'values, callback',
        'Returns true if all callback results are truthy. Empty arrays return true.',
    ],
    ['chunk', 'values, size', 'Splits an array into consecutive groups of at most size elements.'],
    ['contains', 'values, target', 'Tests whether an array contains a value using raw equality.'],
    ['union', 'left, right', 'Returns distinct values from both arrays in first-occurrence order.'],
    ['intersection', 'left, right', 'Returns distinct left-hand values also present on the right.'],
    ['difference', 'left, right', 'Returns distinct left-hand values absent on the right.'],
    [
        'symmetric_difference',
        'left, right',
        'Returns distinct values present on exactly one side, preserving order.',
    ],
]);
for (const symbol of arrayMembers) {
    delete symbol.url;
    symbol.returns =
        symbol.name === 'array.reduce'
            ? 'any'
            : symbol.name === 'array.find'
              ? 'any|nil'
              : symbol.name === 'array.index_of'
                ? 'number|nil'
                : ['array.any', 'array.all', 'array.contains'].includes(symbol.name)
                  ? 'boolean'
                  : 'table';
    if (symbol.name === 'array.find') symbol.returnTypes = ['any|nil', 'number|nil'];
    if (symbol.name === 'array.partition') symbol.returnTypes = ['table', 'table'];
}
builtins.set('array', {
    name: 'array',
    kind: 'module',
    description: 'Catfood dense array helpers.',
    members: new Map(arrayMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const objectMembers = functions('object', [
    ['keys', 'value', 'Returns an array of string keys in sorted order.'],
    ['values', 'value', 'Returns an array of values in sorted key order.'],
    ['entries', 'value', 'Returns an array of {key, value} tables in sorted key order.'],
    [
        'merge',
        'left, right',
        'Returns a shallow copy of two objects. Right-hand values override matching left-hand keys.',
    ],
    [
        'pick',
        'value, keys',
        'Returns a new object containing only the requested string keys that exist.',
    ],
    ['omit', 'value, keys', 'Returns a new object excluding the requested string keys.'],
    [
        'map_values',
        'value, callback',
        'Maps each value using callback(value, key), preserving keys. Nil results are rejected.',
    ],
    [
        'filter',
        'value, callback',
        'Returns keys and values for which callback(value, key) is truthy.',
    ],
    ['count', 'value', 'Returns the number of raw string keys in an object.'],
    ['has', 'value, key', 'Tests whether an object contains a raw key, including false values.'],
    ['get', 'value, key, default?', 'Returns the raw field, or the default only if it is absent.'],
    [
        'rename_keys',
        'value, mapping',
        'Copies an object using supplied key renames; destination collisions raise an error.',
    ],
    ['invert', 'value', 'Swaps keys with unique string values.'],
]);
for (const symbol of objectMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns =
        name === 'count'
            ? 'number'
            : name === 'has'
              ? 'boolean'
              : name === 'get'
                ? 'any|nil'
                : 'table';
}
builtins.set('object', {
    name: 'object',
    kind: 'module',
    description: 'Catfood string-keyed object helpers.',
    members: new Map(objectMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const numberMembers = functions('number', [
    ['clamp', 'value, min, max', 'Restricts a finite number to an inclusive range.'],
    [
        'round',
        'value, decimals?',
        'Rounds to 0–15 decimal places (default 0), with ties away from zero.',
    ],
    ['lerp', 'start, finish, alpha', 'Linearly interpolates or extrapolates between two numbers.'],
    ['sign', 'value', 'Returns -1, 0, or 1 depending on the sign.'],
    [
        'remap',
        'value, inMin, inMax, outMin, outMax',
        'Maps a number between ranges without clamping. The input range must be nonempty.',
    ],
    ['is_finite', 'value', 'Reports whether a value is a finite Lua number.'],
    [
        'is_integer',
        'value',
        'Reports whether a value is an integer within the exact integer range.',
    ],
    ['gcd', 'a, b', 'Returns the greatest common divisor of two exact integers.'],
    [
        'lcm',
        'a, b',
        'Returns the least common multiple, rejecting results outside the exact integer range.',
    ],
    ['divmod', 'a, b', 'Returns floor division quotient and remainder, with a nonzero divisor.'],
    ['wrap', 'value, min, max', 'Wraps a number into the half-open range [min, max).'],
    [
        'snap',
        'value, step, origin?',
        'Rounds to the nearest positive step from origin (default zero).',
    ],
    [
        'approx_equal',
        'a, b, tolerance?',
        'Tests whether two finite numbers differ by at most an absolute tolerance (default 1e-9).',
    ],
    [
        'smoothstep',
        'min, max, value',
        'Returns cubic smooth interpolation in the range 0–1, clamped at both endpoints.',
    ],
]);
for (const symbol of numberMembers) {
    delete symbol.url;
    symbol.returns = ['number.is_finite', 'number.is_integer', 'number.approx_equal'].includes(
        symbol.name,
    )
        ? 'boolean'
        : 'number';
    if (symbol.name === 'number.divmod') symbol.returnTypes = ['number', 'number'];
}
builtins.set('number', {
    name: 'number',
    kind: 'module',
    description: 'Catfood numeric helpers.',
    members: new Map(numberMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const durationMembers = functions('duration', [
    [
        'parts',
        'seconds',
        'Splits a nonnegative duration into days, hours, minutes, seconds and milliseconds.',
    ],
    [
        'from_parts',
        'days, hours, minutes, seconds, milliseconds?',
        'Combines normalized duration parts into seconds.',
    ],
    [
        'format',
        'seconds, includeMilliseconds?',
        'Formats a duration as HH:MM:SS, optionally including milliseconds.',
    ],
    [
        'parse',
        'value',
        'Parses M:SS or H:MM:SS, optionally with one to three fractional second digits.',
    ],
]);
for (const symbol of durationMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns = name === 'parts' ? 'table' : name === 'format' ? 'string' : 'number';
}
durationMembers[0].returnShape = tableShape({
    days: 'number',
    hours: 'number',
    minutes: 'number',
    seconds: 'number',
    milliseconds: 'number',
});
builtins.set('duration', {
    name: 'duration',
    kind: 'module',
    description: 'Catfood local duration conversion and formatting.',
    members: new Map(durationMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const fmtMembers = functions('fmt', [
    [
        'number',
        'value, decimals?',
        'Formats a number with comma-grouped thousands and fixed decimal precision (default zero).',
    ],
    [
        'percent',
        'value, decimals?',
        'Formats a ratio as a percentage with fixed decimals (default one).',
    ],
    [
        'bytes',
        'value, binary?, decimals?',
        'Formats a nonnegative byte count with binary units by default, or SI units when binary is false.',
    ],
]);
for (const symbol of fmtMembers) {
    delete symbol.url;
    symbol.returns = 'string';
}
builtins.set('fmt', {
    name: 'fmt',
    kind: 'module',
    description: 'Catfood readable number formatting.',
    members: new Map(fmtMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const gridMembers = functions('grid', [
    ['size', 'rows', 'Returns width, height and cell count for supplied rectangular rows.'],
    [
        'new',
        'width, height, fill?',
        'Creates a rectangular grid with a supplied fill value (default 0).',
    ],
    [
        'map',
        'rows, callback',
        'Maps cells using callback(value, x, y), with one-based coordinates.',
    ],
    [
        'rotate',
        'rows, turns?',
        'Returns a rotated copy in clockwise quarter-turns (default one). Negative turns are supported.',
    ],
    ['transpose', 'rows', 'Returns a copy with rows and columns exchanged.'],
    ['flip', 'rows, axis', 'Mirrors a grid along x or y.'],
    ['count', 'rows, target', 'Counts grid cells matching the target by raw equality.'],
    [
        'crop',
        'rows, x, y, width, height',
        'Returns a rectangular subgrid at one-based coordinates, entirely inside the source.',
    ],
    [
        'overlay',
        'base, patch, x, y, transparent?',
        'Copies a supplied patch into a new base grid. Optional transparent cells are skipped by raw equality.',
    ],
    [
        'from_text',
        'value',
        'Converts a rectangular UTF-8 text layout to a grid of code-point strings.',
    ],
    [
        'to_text',
        'rows, separator?',
        'Joins string cells with an optional separator and rows with line feeds.',
    ],
    [
        'bounds',
        'rows, empty',
        'Returns the smallest rectangular bounds containing nonempty cells, or nil.',
    ],
    ['trim', 'rows, empty', 'Crops a grid to its nonempty bounds.'],
    [
        'flood_fill',
        'rows, x, y, replacement',
        'Returns a copy with a connected four-neighbor region of equal cells replaced.',
    ],
    [
        'region_sizes',
        'rows, target',
        'Returns descending sizes of four-neighbor connected components matching target.',
    ],
    [
        'replace',
        'rows, target, replacement',
        'Returns a new grid with every raw-equality target cell replaced.',
    ],
    [
        'resize',
        'rows, width, height, fill?',
        'Returns a resized copy, anchored at the top left, padding with the supplied fill.',
    ],
    [
        'tile',
        'rows, repeatX, repeatY',
        'Repeats a supplied grid horizontally and vertically to form a larger layout.',
    ],
]);
for (const symbol of gridMembers) {
    delete symbol.url;
    symbol.returns =
        symbol.name === 'grid.count'
            ? 'number'
            : symbol.name === 'grid.to_text'
              ? 'string'
              : symbol.name === 'grid.bounds'
                ? 'table|nil'
                : 'table';
    if (symbol.name === 'grid.bounds')
        symbol.returnShape = tableShape({
            min_x: 'number',
            min_y: 'number',
            max_x: 'number',
            max_y: 'number',
            width: 'number',
            height: 'number',
        });
    if (symbol.name === 'grid.region_sizes')
        symbol.returnShape = {
            type: 'table',
            kind: 'table',
            element: { type: 'number', kind: 'variable' },
        };
}
gridMembers[0].returnShape = tableShape({ width: 'number', height: 'number', cells: 'number' });
builtins.set('grid', {
    name: 'grid',
    kind: 'module',
    description: 'Catfood rectangular layout transformations for supplied data.',
    members: new Map(gridMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const statsMembers = functions('stats', [
    [
        'summary',
        'values',
        'Returns count, sum, min, max and mean for a dense array of finite numbers.',
    ],
    ['sum', 'values', 'Returns the sum of a numeric array, or zero for an empty array.'],
    ['mean', 'values', 'Returns arithmetic mean, or nil for an empty array.'],
    ['median', 'values', 'Returns the median, or nil for an empty array.'],
    [
        'percentile',
        'values, percent',
        'Returns the linearly interpolated percentile (0–100), or nil for an empty array.',
    ],
    ['variance', 'values', 'Returns population variance, or nil for an empty array.'],
    ['stddev', 'values', 'Returns population standard deviation, or nil for an empty array.'],
    ['cumulative_sum', 'values', 'Returns running totals of the supplied numeric array.'],
    [
        'moving_average',
        'values, window',
        'Returns arithmetic means of consecutive complete windows.',
    ],
    [
        'histogram',
        'values, width, origin?',
        'Returns sorted nonempty half-open histogram bins with min, max and count.',
    ],
    [
        'weighted_mean',
        'values, weights',
        'Returns a weighted mean using nonnegative weights, or nil if the total weight is zero.',
    ],
    [
        'covariance',
        'left, right',
        'Returns population covariance of equal-length arrays, or nil for empty arrays.',
    ],
    [
        'correlation',
        'left, right',
        'Returns Pearson correlation, or nil when either series has zero variance or is empty.',
    ],
    [
        'normalize',
        'values',
        'Returns values linearly scaled to 0–1; constant arrays become all zeroes.',
    ],
]);
for (const symbol of statsMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns = [
        'summary',
        'cumulative_sum',
        'moving_average',
        'histogram',
        'normalize',
    ].includes(name)
        ? 'table'
        : name === 'sum'
          ? 'number'
          : 'number|nil';
    if (name === 'histogram')
        symbol.returnShape = {
            type: 'table',
            kind: 'table',
            element: tableShape({ min: 'number', max: 'number', count: 'number' }),
        };
    else if (['cumulative_sum', 'moving_average', 'normalize'].includes(name))
        symbol.returnShape = {
            type: 'table',
            kind: 'table',
            element: { type: 'number', kind: 'variable' },
        };
}
statsMembers[0].returnShape = tableShape({
    count: 'number',
    sum: 'number',
    min: 'number|nil',
    max: 'number|nil',
    mean: 'number|nil',
});
builtins.set('stats', {
    name: 'stats',
    kind: 'module',
    description: 'Catfood descriptive statistics for numeric arrays.',
    members: new Map(statsMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const csvMembers = functions('csv', [
    [
        'decode',
        'value, delimiter?',
        'Parses CSV or TSV into arrays of string fields. Supports quoted fields and embedded line breaks.',
    ],
    [
        'encode',
        'rows, delimiter?',
        'Encodes dense rows of strings, finite numbers or booleans using CSV quoting and CRLF line endings.',
    ],
    [
        'to_objects',
        'rows',
        'Uses the first row as unique column names and returns string-valued objects.',
    ],
    [
        'from_objects',
        'records, columns',
        'Creates header and data rows from supplied objects in explicit column order.',
    ],
]);
for (const symbol of csvMembers) {
    delete symbol.url;
    symbol.returns = symbol.name === 'csv.encode' ? 'string' : 'table';
}
csvMembers[0].returnShape = {
    type: 'table',
    kind: 'table',
    element: { type: 'table', kind: 'table', element: { type: 'string', kind: 'variable' } },
};
builtins.set('csv', {
    name: 'csv',
    kind: 'module',
    description: 'Catfood delimited text data helpers.',
    members: new Map(csvMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const colorMembers = functions('color', [
    [
        'rgb',
        'r, g, b, a?',
        'Creates a color with integer RGBA channels 0–255; alpha defaults to 255.',
    ],
    ['from_hex', 'value', 'Parses #RGB, #RGBA, #RRGGBB, or #RRGGBBAA into a color.'],
    [
        'to_hex',
        'value, includeAlpha?',
        'Formats a color as uppercase hex; includes alpha by default when not opaque.',
    ],
    ['from_argb', 'value', 'Decodes a signed or unsigned 32-bit ARGB value (AARRGGBB).'],
    ['to_argb', 'value', 'Encodes a color as an unsigned 32-bit ARGB value.'],
    ['from_rgb24', 'value', 'Decodes a 24-bit RGB value with opaque alpha.'],
    ['to_rgb24', 'value', 'Encodes a color as a 24-bit RGB value, ignoring alpha.'],
    ['mix', 'left, right, amount', 'Mixes RGBA channels with amount from 0 to 1.'],
    [
        'with_alpha',
        'value, alpha',
        'Returns a new color with an explicit alpha channel from 0 to 255.',
    ],
    [
        'hsv',
        'h, s, v, a?',
        'Converts hue in degrees and saturation/value in 0–1 into an RGBA color.',
    ],
    ['to_hsv', 'value', 'Converts an RGBA color to hue in degrees, saturation, value and alpha.'],
    [
        'composite',
        'front, back',
        'Composites a foreground color over a background using straight alpha.',
    ],
    [
        'gradient',
        'left, right, count',
        'Returns evenly spaced RGBA colors, including both endpoints when count exceeds one.',
    ],
    ['invert', 'value', 'Inverts RGB channels while preserving alpha.'],
    ['brightness', 'value', 'Returns weighted normalized RGB brightness, ignoring alpha.'],
    ['grayscale', 'value', 'Returns a weighted grayscale color, preserving alpha.'],
]);
const rgbaShape = tableShape({ r: 'number', g: 'number', b: 'number', a: 'number' });
for (const symbol of colorMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns =
        name === 'to_hex'
            ? 'string'
            : ['to_argb', 'to_rgb24', 'brightness'].includes(name)
              ? 'number'
              : 'table';
    if (symbol.returns === 'table')
        symbol.returnShape =
            name === 'to_hsv'
                ? tableShape({ h: 'number', s: 'number', v: 'number', a: 'number' })
                : name === 'gradient'
                  ? { type: 'table', kind: 'table', element: rgbaShape }
                  : rgbaShape;
}
builtins.set('color', {
    name: 'color',
    kind: 'module',
    description: 'Catfood RGBA color utilities.',
    members: new Map(colorMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const minecraftDataMembers = functions('minecraft', [
    [
        'strip_formatting',
        'text',
        'Removes recognized legacy section-sign color/style codes, preserving other text and unknown codes. Offline, API 75.',
    ],
    ['block_position', 'x, y, z', 'Floors supplied coordinates to integer block coordinates.'],
    [
        'chunk_position',
        'x, z',
        'Converts supplied block coordinates to chunk indices, including negative coordinates.',
    ],
    [
        'chunk_key',
        'chunkX, chunkZ',
        'Formats integer chunk indices into a canonical x,z string key.',
    ],
    ['parse_chunk_key', 'value', 'Parses an x,z chunk key into integer coordinates.'],
    [
        'block_key',
        'x, y, z',
        'Formats integer block coordinates into a canonical x,y,z string key.',
    ],
    ['parse_block_key', 'value', 'Parses an x,y,z block key into integer coordinates.'],
    ['chunk_local', 'x, z', 'Returns block offsets (0–15) within the supplied chunk position.'],
    [
        'chunk_bounds',
        'chunkX, chunkZ',
        'Returns inclusive min_x, max_x, min_z and max_z block coordinates for a chunk.',
    ],
    ['region_position', 'x, z', 'Converts supplied block coordinates to 512-block region indices.'],
    ['chunk_region', 'chunkX, chunkZ', 'Converts chunk coordinates to region indices.'],
    ['region_local_chunk', 'chunkX, chunkZ', 'Returns chunk offsets (0–31) within a region.'],
    [
        'region_bounds',
        'regionX, regionZ',
        'Returns inclusive theoretical block bounds for a 512-block region.',
    ],
    [
        'cuboid',
        'first, second',
        'Builds inclusive integer block bounds, dimensions and volume from two supplied block positions.',
    ],
    [
        'cuboid_contains',
        'box, point',
        'Tests whether a supplied block position is inside inclusive cuboid bounds.',
    ],
    [
        'cuboid_intersection',
        'left, right',
        'Returns overlapping cuboid bounds, or nil when the boxes are disjoint.',
    ],
    [
        'cuboid_chunk_span',
        'box',
        'Returns inclusive chunk indices touched by a supplied cuboid and the chunk count.',
    ],
    [
        'cuboid_materials',
        'box, thickness?',
        'Estimates solid, shell, walls, floor and roof block counts for a supplied cuboid. Thickness defaults to one block.',
    ],
    [
        'circle_layout',
        'radius, thickness?',
        'Returns a Boolean grid for a supplied block-centered disk or ring radius.',
    ],
    [
        'cylinder_materials',
        'radius, height, thickness?',
        'Estimates block counts for a discrete cylinder, ring walls, floor, roof and closed shell.',
    ],
    [
        'sphere_materials',
        'radius, thickness?',
        'Estimates solid and hollow block-centered sphere counts from a supplied radius.',
    ],
    ['clock', 'ticks', 'Converts supplied world clock ticks to day index, tick, hour and minute.'],
    ['clock_text', 'ticks', 'Formats supplied world clock ticks as HH:MM.'],
    [
        'ticks_to_seconds',
        'ticks',
        'Converts a nonnegative integer duration in ticks into nominal seconds at 20 TPS.',
    ],
    [
        'seconds_to_ticks',
        'seconds',
        'Converts a nonnegative duration in seconds to the nearest nominal tick at 20 TPS.',
    ],
    [
        'convert_dimension',
        'x, z, from, to',
        'Converts supplied horizontal coordinates between Overworld (0) and Nether (-1); does not move a player.',
    ],
    [
        'nbt_get',
        'tag, path',
        'Looks up a typed NBT node using a dense path of compound key strings and one-based list indices (up to 16 steps). Returns nil for missing tags, mismatched containers or scalar traversal. An empty path returns the supplied node. Preserves tag types and exact long strings. Requires API 37 helpers.',
    ],
    [
        'inventory_find',
        'items, registry_name, damage?, capacity?',
        'Finds supplied inventory entries by exact game registry name and optional damage/subtype. Returns original item records sorted by slot. Display names are optional. Default capacity 36. Requires bundled API 34 helpers.',
    ],
    [
        'inventory_count',
        'items, registry_name, damage?, capacity?',
        'Counts items matching an exact registry name and optional damage/subtype in a supplied snapshot. Default capacity 36. Requires bundled API 34 helpers.',
    ],
    [
        'inventory_summary',
        'items, capacity?',
        'Summarizes a supplied list of occupied slots: occupied, free, total_items, and counts by name. Default capacity is 36.',
    ],
    [
        'inventory_free_slots',
        'items, capacity?',
        'Returns sorted empty zero-based slot indices in a supplied inventory; capacity defaults to 36 and must be at most 4096.',
    ],
    [
        'inventory_slot',
        'items, slot, capacity?',
        'Looks up an item in a supplied inventory snapshot, returning nil if empty.',
    ],
    [
        'inventory_diff',
        'before, after, capacity?, identity?',
        'Compares supplied snapshots; identity is name (default) or registry (API 36). Returns added/removed quantities by identity, sorted changed slots and net count. Registry mode ignores display-name-only changes.',
    ],
    [
        'inventory_groups_by_registry',
        'items, capacity?',
        'Groups supplied items by registry name and damage/subtype, with total count and sorted slots. Display names are optional. Requires API 35 helpers.',
    ],
    [
        'inventory_diff_by_registry',
        'before, after, capacity?',
        'Compares supplied snapshots by registry name, count and damage/subtype. Added/removed quantities use registry-name keys; changed_slots are sorted. Requires API 35 helpers.',
    ],
    [
        'inventory_groups',
        'items, capacity?, identity?',
        'Groups supplied snapshots by name (default) or registry identity (API 36), then damage/subtype. Registry mode returns registry_name instead of name.',
    ],
    [
        'stack_plan',
        'count, maxStack?',
        'Calculates full stacks, remainder, and total stacks for a supplied item count; default maximum stack size is 64.',
    ],
    [
        'recipe_plan',
        'recipe, target, available?',
        'Plans supplied count-map recipes, or API 66 discovered recipes against inventory stacks. Discovered plans add craftable and slot allocations, with required/missing ingredient arrays; matches metadata, wildcards and overlapping alternatives. Does not craft items.',
    ],
    [
        'recipe_capacity',
        'recipe, available',
        'Calculates maximum crafts/output from supplied count maps, or API 66 discovered recipes and inventory stacks, respecting metadata and shared ingredient alternatives.',
    ],
    [
        'blueprint_materials',
        'layers, palette, empty?',
        'Counts materials in supplied equal-sized grid layers using a token palette; empty token defaults to a period.',
    ],
    [
        'blueprint_rotate',
        'layers, turns?',
        'Rotates supplied blueprint layers horizontally in clockwise quarter-turns.',
    ],
    [
        'blueprint_flip',
        'layers, axis',
        'Returns a blueprint mirrored along x, y, or z, where y is the layer axis.',
    ],
    [
        'blueprint_heightmap',
        'layers, empty?',
        'Returns a grid of highest nonempty layer indices, zero for empty columns.',
    ],
    [
        'material_shortages',
        'required, available',
        'Returns missing counts from two supplied material-count objects.',
    ],
    [
        'material_merge',
        'left, right',
        'Adds corresponding material counts from two objects into a new object.',
    ],
    [
        'material_scale',
        'counts, copies',
        'Multiplies supplied material counts by a nonnegative integer number of copies.',
    ],
    ['material_total', 'counts', 'Returns the total item count across supplied materials.'],
    [
        'material_stacks',
        'counts, limits?',
        'Returns per-material stack plans and total_stacks using optional caller-supplied stack limits.',
    ],
]);
const horizontalShape = tableShape({ x: 'number', z: 'number' });
const boundsShape = tableShape({
    min_x: 'number',
    max_x: 'number',
    min_z: 'number',
    max_z: 'number',
});
const cuboidShape = tableShape({
    min_x: 'number',
    min_y: 'number',
    min_z: 'number',
    max_x: 'number',
    max_y: 'number',
    max_z: 'number',
    width: 'number',
    height: 'number',
    depth: 'number',
    volume: 'number',
});
const minecraftDataShapes = {
    nbt_get: tableShape({ type: 'string', value: 'any' }),
    inventory_find: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            slot: 'number',
            registry_name: 'string',
            count: 'number',
            damage: 'number|nil',
            name: 'string|nil',
            id: 'number|nil',
        }),
    },
    block_position: pointShape,
    chunk_position: horizontalShape,
    chunk_local: horizontalShape,
    chunk_bounds: boundsShape,
    region_position: horizontalShape,
    chunk_region: horizontalShape,
    region_local_chunk: horizontalShape,
    region_bounds: boundsShape,
    clock: tableShape({ day: 'number', tick: 'number', hour: 'number', minute: 'number' }),
    convert_dimension: horizontalShape,
    inventory_summary: tableShape({
        occupied: 'number',
        free: 'number',
        total_items: 'number',
        counts: 'table',
    }),
    inventory_free_slots: {
        type: 'table',
        kind: 'table',
        element: { type: 'number', kind: 'variable' },
    },
    inventory_slot: tableShape({
        slot: 'number',
        name: 'string',
        count: 'number',
        damage: 'number|nil',
    }),
    stack_plan: tableShape({ full: 'number', remainder: 'number', stacks: 'number' }),
};
Object.assign(minecraftDataShapes, {
    cuboid: cuboidShape,
    cuboid_intersection: cuboidShape,
    cuboid_chunk_span: tableShape({
        min_x: 'number',
        max_x: 'number',
        min_z: 'number',
        max_z: 'number',
        count: 'number',
    }),
});
Object.assign(minecraftDataShapes, {
    cuboid_materials: tableShape({
        solid: 'number',
        shell: 'number',
        walls: 'number',
        floor: 'number',
        roof: 'number',
    }),
    inventory_diff: tableShape({
        added: 'table',
        removed: 'table',
        changed_slots: {
            type: 'table',
            kind: 'table',
            element: { type: 'number', kind: 'variable' },
        },
        net_items: 'number',
    }),
    inventory_groups: {
        type: 'table',
        kind: 'table',
        element: tableShape({
            name: 'string|nil',
            registry_name: 'string|nil',
            damage: 'number',
            count: 'number',
            slots: { type: 'table', kind: 'table', element: { type: 'number', kind: 'variable' } },
        }),
    },
});
Object.assign(minecraftDataShapes, {
    circle_layout: {
        type: 'table',
        kind: 'table',
        element: { type: 'table', kind: 'table', element: { type: 'boolean', kind: 'variable' } },
    },
    cylinder_materials: tableShape({
        solid: 'number',
        shell: 'number',
        walls: 'number',
        floor: 'number',
        roof: 'number',
    }),
    sphere_materials: tableShape({ solid: 'number', shell: 'number' }),
});
Object.assign(minecraftDataShapes, {
    recipe_plan: tableShape({
        crafts: 'number',
        produced: 'number',
        extra: 'number',
        required: 'table',
        missing: 'table',
        craftable: 'boolean|nil',
        allocations: {
            type: 'table',
            kind: 'table',
            element: tableShape({ ingredient: 'number', slot: 'number', count: 'number' }),
        },
    }),
    recipe_capacity: tableShape({ crafts: 'number', produced: 'number' }),
});
Object.assign(minecraftDataShapes, {
    blueprint_materials: tableShape({
        width: 'number',
        depth: 'number',
        height: 'number',
        blocks: 'number',
        empty: 'number',
        counts: 'table',
    }),
    material_shortages: tableShape({}),
    material_stacks: tableShape({ materials: 'table', total_stacks: 'number' }),
});
Object.assign(minecraftDataShapes, {
    parse_chunk_key: horizontalShape,
    parse_block_key: pointShape,
});
minecraftDataShapes.inventory_groups_by_registry = {
    type: 'table',
    kind: 'table',
    element: tableShape({
        registry_name: 'string',
        damage: 'number',
        count: 'number',
        slots: { type: 'table', kind: 'table', element: { type: 'number', kind: 'variable' } },
    }),
};
minecraftDataShapes.inventory_diff_by_registry = minecraftDataShapes.inventory_diff;
for (const name of ['inventory_groups_by_registry', 'inventory_diff_by_registry']) {
    const symbol = minecraftDataMembers.find((s) => s.name === 'minecraft.' + name);
    symbol.deprecated = true;
    symbol.description =
        'Compatibility alias from API 35. Prefer ' +
        (name.includes('groups')
            ? 'minecraft.inventory_groups(items, capacity, "registry")'
            : 'minecraft.inventory_diff(before, after, capacity, "registry")') +
        '.';
}
for (const symbol of minecraftDataMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns =
        name === 'cuboid_contains'
            ? 'boolean'
            : ['strip_formatting', 'clock_text', 'chunk_key', 'block_key'].includes(name)
              ? 'string'
              : [
                      'ticks_to_seconds',
                      'seconds_to_ticks',
                      'material_total',
                      'inventory_count',
                  ].includes(name)
                ? 'number'
                : ['inventory_slot', 'cuboid_intersection', 'nbt_get'].includes(name)
                  ? 'table|nil'
                  : 'table';
    symbol.returnShape = minecraftDataShapes[name];
}
builtins.set('minecraft', {
    name: 'minecraft',
    kind: 'module',
    description: 'Offline Minecraft data calculations. Does not query or alter the game.',
    members: new Map(minecraftDataMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const snapshotMembers = functions('snapshot', [
    ['available', '', 'Returns whether a Forge snapshot was loaded into this local debug session.'],
    ['data', '', 'Returns a copy of the complete imported snapshot, or nil.'],
    [
        'player',
        '',
        'Returns captured local player status, position, rotation, experience, and selected slot, or nil.',
    ],
    ['position', '', 'Returns captured x, y, z coordinates, or nil.'],
    ['rotation', '', 'Returns captured yaw and pitch, or nil.'],
    ['experience', '', 'Returns captured level, total and progress, or nil.'],
    ['world', '', 'Returns captured time, weather, difficulty and local biome, or nil.'],
    ['inventory', '', 'Returns captured occupied slots, or nil when no snapshot is loaded.'],
    [
        'inventory_slot',
        'slot',
        'Returns the captured item in slot 0–35, or nil if empty or unloaded.',
    ],
    ['held_item', '', 'Returns the captured item in the selected hotbar slot, or nil.'],
    ['world_time', '', 'Returns the captured world clock ticks, or nil.'],
    ['fps', '', 'Returns the FPS recorded at capture, or nil.'],
    ['captured_at', '', 'Returns the capture timestamp in epoch milliseconds, or nil.'],
]);
const snapshotItem = tableShape({
    slot: 'number',
    name: 'string',
    count: 'number',
    damage: 'number',
});
const snapshotInventory = { type: 'table', kind: 'table', element: snapshotItem };
const snapshotPlayer = tableShape({
    name: 'string',
    position: pointShape,
    rotation: rotationShape,
    experience: xpShape,
    health: 'number',
    max_health: 'number',
    food_level: 'number',
    saturation: 'number',
    armor: 'number',
    dimension: 'number',
    selected_slot: 'number',
    eye_height: 'number',
    on_ground: 'boolean',
    creative: 'boolean',
    spectator: 'boolean',
    alive: 'boolean',
});
const snapshotWorld = tableShape({
    time: 'number',
    total_time: 'number',
    raining: 'boolean',
    thundering: 'boolean',
    daytime: 'boolean',
    difficulty: 'string',
    biome: 'string',
});
const snapshotShapes = {
    player: snapshotPlayer,
    position: pointShape,
    rotation: rotationShape,
    experience: xpShape,
    world: snapshotWorld,
    inventory: snapshotInventory,
    inventory_slot: snapshotItem,
    held_item: snapshotItem,
    data: tableShape({
        schema: 'number',
        source: 'string',
        captured_at: 'number',
        player: snapshotPlayer,
        world: snapshotWorld,
        inventory: snapshotInventory,
        client: tableShape({ fps: 'number' }),
    }),
};
for (const symbol of snapshotMembers) {
    delete symbol.url;
    const name = symbol.name.split('.').at(-1);
    symbol.returns =
        name === 'available'
            ? 'boolean'
            : ['world_time', 'fps', 'captured_at'].includes(name)
              ? 'number|nil'
              : 'table|nil';
    symbol.returnShape = snapshotShapes[name];
}
builtins.set('snapshot', {
    name: 'snapshot',
    kind: 'module',
    description:
        'Local debugger only: read-only data from an explicitly imported single-player Forge snapshot, not live game access.',
    members: new Map(snapshotMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const runtimeMembers = functions('catfood', [
    [
        'on_chat',
        'callback, kind?',
        'Observes copied incoming chat packets, resolved with Minecraft localization/formatting on the client thread. Kind all (default), chat, system or actionbar. Returns a disconnectable listener or nil,error. Separate capture from the packets API; Stop/failure/reload cleans up. Managed Execute, API 64.',
    ],
    [
        'has',
        'function_name',
        'Reports whether this runtime implements a named mc function. This does not validate the client mappings.',
    ],
    ['functions', '', 'Lists all implemented mc function names.'],
    [
        'on_tick',
        'fn',
        'Runs fn(tick) for observed player tick changes. Returns a connection with disconnect(). Execute owns the subscription; Stop unloads the script.',
    ],
    [
        'on_key',
        'key, fn',
        'Runs fn() on a fresh LWJGL key press while Minecraft has focus and no screen is open. Use uppercase names such as F6. Returns a connection with disconnect().',
    ],
    [
        'on_mouse',
        'button, fn',
        'Runs fn() on a fresh mouse-button press while Minecraft has focus and no screen is open. Buttons are 0 left, 1 right, 2 middle (valid range 0 to 15). Held buttons wait for release and another press. Requires API 26.',
    ],
    [
        'after',
        'seconds, fn',
        'Runs fn() once after a delay of 0 to 86400 seconds, including at menus. Returns a connection with disconnect(). Stop cancels the timer. Requires runtime API 6.',
    ],
    [
        'every',
        'seconds, fn',
        'Runs fn() repeatedly, with 0.01 to 86400 seconds between completion and the next call. Returns a connection with disconnect(). Stop cancels the timer. Requires runtime API 6.',
    ],
    [
        'on_screen_change',
        'fn, interval?',
        'Observes screen snapshot changes, including initial state; calls fn(current, previous). Timer defaults to 0.1 seconds. Returns a disconnectable connection. Requires API 33.',
    ],
    [
        'on_container_change',
        'fn, interval?',
        'Observes copied window/slot/item snapshot changes, including initial state; calls fn(current, previous). Defaults to 0.25 seconds. Polling can miss changes between samples. Requires API 33.',
    ],
    [
        'on_world_join',
        'fn',
        'Runs fn() when a player world is observed, including the current world on first observation. A direct world replacement delivers leave before join. Returns a connection with disconnect(). Requires runtime API 9.',
    ],
    [
        'on_world_leave',
        'fn',
        'Runs fn() when an observed player world disappears or is replaced. Stop removes the subscription without emitting a leave event. Returns a connection with disconnect(). Requires runtime API 9.',
    ],
]);
for (const symbol of runtimeMembers) delete symbol.url;
runtimeMembers.push(
    {
        name: 'catfood.version',
        kind: 'variable',
        type: 'string',
        description: 'Loaded Catfood runtime version.',
    },
    {
        name: 'catfood.api_version',
        kind: 'variable',
        type: 'number',
        description: 'Loaded game API version.',
    },
);
builtins.set('catfood', {
    name: 'catfood',
    kind: 'module',
    description: 'Catfood runtime version and capabilities.',
    members: new Map(runtimeMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const connectionShape = tableShape({
    disconnect: {
        kind: 'function',
        params: [],
        description: 'Disconnects this callback. Safe to call more than once.',
    },
});
for (const name of [
    'on_tick',
    'on_key',
    'on_mouse',
    'after',
    'every',
    'on_world_join',
    'on_world_leave',
    'on_screen_change',
    'on_container_change',
    'on_chat',
]) {
    const symbol = builtins.get('catfood').members.get(name);
    symbol.returnShape = connectionShape;
    symbol.returns = 'table';
}
builtins.get('catfood').members.get('on_chat').returns = 'table|nil';
builtins.get('catfood').members.get('on_chat').returnTypes = ['table|nil', 'string|nil'];
const playerEventNames =
    'healthChange, hungerChange, armorChange, experienceChange, levelChange, hotbarSelectionChange, effectAdded, effectChanged, effectRemoved, death, respawn, weatherChange, daytimeChange, difficultyChange, positionChange, rotationChange, sprintingChange, sneakingChange, groundChange, waterChange, lavaChange, burningChange, usingItemChange, flyingChange, velocityChange, airChange, absorptionChange, maxHealthChange, sleepingChange, inventoryChange, heldItemChange, cursorItemChange, scoreboardChange, sidebarChange, tabPlayerAdded, tabPlayerRemoved, tabPlayerChanged, nearbyEntityAdded, nearbyEntityRemoved, targetBlockChange, targetEntityChange, biomeChange, lightChange';
const eventMembers = functions('events', [
    [
        'on',
        'event, callback',
        'Observes ' +
            playerEventNames +
            '. One 100 ms sampler per script, quiet baseline, independent payload copies. Hotbar values are 1-9. Position is {x,y,z}; rotation {yaw,pitch}; movement flags are boolean. Inventory contains inventory/armor arrays. Tab events carry uuid plus previous/current records. Missing items/sidebars/targets and unloaded biome/light are false. Targets compare block coordinates/face or entity ID. Biome/light payloads add position/previous_position. API 68 status; 69 world; 70 movement/state/inventory; 71 scoreboard/roster; 72 targets/environment; 73 nearby mob/player appearances and disappearances (64-block radius, 128 per kind). Nearby events carry kind/id/optional uuid plus current or previous snapshot. API 74 adds velocity, air, absorption, max-health and sleeping changes using the existing player snapshot.',
    ],
    [
        'once',
        'event, callback',
        'Registers one game event callback and removes it before its first invocation. Same sampling, payload and API-version rules as events.on.',
    ],
    [
        'off',
        'subscription',
        "Removes this script's event subscription. Returns true if removed, false if already inactive; rejects foreign/invalid handles. Stop/failure/reload remove all subscriptions. API 68.",
    ],
    [
        'watch_blocks',
        'positions, callback',
        'Observes sampled block identity, metadata, properties and loaded/unloaded changes. Quiet initial baseline; callback receives {changes={index,position,previous,current}[]}. Unloaded blocks are false. Shares 128 positions and 32 subscriptions per script; uses 100 ms sampling. API 69.',
    ],
    [
        'names',
        '',
        'Returns a fresh sorted array of supported names for events.on/once; excludes watch_blocks. Does not query game state. API 74.',
    ],
    [
        'stats',
        '',
        'Returns subscriptions, watched_blocks, sampling and an isolated by_event count map (watch_blocks counts watchers). Sampling means the shared timer exists, not that a player/world is present. API 74.',
    ],
    [
        'clear',
        '',
        'Disconnects all current event and block-watch subscriptions in this run. Returns the number removed; pending deliveries are suppressed. Other catfood/task callbacks are unaffected. API 74.',
    ],
]);
const eventConnectionShape = tableShape({
    disconnect: {
        kind: 'function',
        params: [],
        returns: 'boolean',
        description: 'Removes this event subscription; returns false when already inactive.',
    },
});
for (const member of eventMembers) {
    delete member.url;
    member.returns =
        member.name === 'events.off'
            ? 'boolean'
            : member.name === 'events.clear'
              ? 'number'
              : 'table';
    if (['events.on', 'events.once', 'events.watch_blocks'].includes(member.name))
        member.returnShape = eventConnectionShape;
    if (member.name === 'events.names')
        member.returnShape = { type: 'table', kind: 'table', element: { type: 'string' } };
    if (member.name === 'events.stats')
        member.returnShape = tableShape({
            subscriptions: 'number',
            watched_blocks: 'number',
            sampling: 'boolean',
            by_event: 'table',
        });
}
builtins.set('events', {
    name: 'events',
    kind: 'module',
    description:
        'Sampled player and world transitions with bounded block watchers; supports require("events"). Managed Execute is required.',
    members: new Map(eventMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const taskMembers = functions('task', [
    [
        'spawn',
        'fn, ...',
        'Queues a function in a script-owned coroutine. Returns its thread. Stop cancels every owned task. Requires managed Execute with runtime API 7.',
    ],
    [
        'delay',
        'seconds, fn, ...',
        'Queues a cancellable task after 0 to 86400 seconds. Returns a thread accepted by task.cancel. The function can call task.wait. Requires managed Execute with runtime API 10.',
    ],
    [
        'wait',
        'seconds?',
        'Yields the main task or a spawned task for 0 to 86400 seconds; defaults to the next scheduler pass. Returns elapsed seconds. Callbacks must use task.spawn to wait.',
    ],
    [
        'cancel',
        'thread',
        'Cancels one task owned by this script. Returns true if cancelled, false if already finished or cancelled. Cancelling the current task ends it without returning. Requires runtime API 9.',
    ],
]);
for (const symbol of taskMembers) {
    delete symbol.url;
    symbol.returns = ['task.spawn', 'task.delay'].includes(symbol.name)
        ? 'thread'
        : symbol.name === 'task.cancel'
          ? 'boolean'
          : 'number';
}
builtins.set('task', {
    name: 'task',
    kind: 'module',
    description: 'Cooperative script-owned tasks; Stop cancels their pending waits.',
    members: new Map(taskMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const compressionMembers = functions('compression', [
    [
        'compress',
        'data, algorithm',
        'Compresses a binary string into an LZ4 or Zstandard frame. Algorithm is lz4 or zstd. Input limit 1 MiB; returns bytes or nil,error. Codec working memory counts toward the script memory guard. API 67.',
    ],
    [
        'decompress',
        'data, algorithm',
        'Decodes one LZ4 or Zstandard frame. Output, LZ4 block size and Zstandard window are limited to 1 MiB. Rejects dictionaries, malformed/truncated input, trailing bytes and concatenated frames; returns bytes or nil,error. API 67.',
    ],
]);
for (const member of compressionMembers) {
    delete member.url;
    member.returns = 'string|nil';
    member.returnTypes = ['string|nil', 'string|nil'];
}
builtins.set('compression', {
    name: 'compression',
    kind: 'module',
    description:
        'Bounded LZ4 and Zstandard frame compression; available through require("compression").',
    members: new Map(compressionMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const httpMembers = functions('http', [
    [
        'request',
        'options',
        'HTTP/HTTPS request with url, optional method, headers, binary body and timeout (0.01 to 60 seconds; default 10). Returns response or nil,error. Response has status, status_text, headers, body, url and ok. Redirects are returned without following. HTTPS verifies certificates. Managed main/task only; I/O yields. API 58.',
    ],
    [
        'get',
        'url, options?',
        'GET through http.request. Options accept headers and timeout. Returns response or nil,error; HTTP error status codes remain responses. Body limit 1 MiB after gzip/deflate decompression. API 58.',
    ],
    [
        'post',
        'url, body, options?',
        'POST a binary string through http.request. Encode JSON explicitly and set Content-Type if needed. Options accept headers and timeout. Returns response or nil,error. API 58.',
    ],
]);
const httpShape = tableShape({
    status: 'number',
    status_text: 'string',
    body: 'string',
    url: 'string',
    ok: 'boolean',
    headers: { type: 'table', kind: 'table', element: { type: 'string|table', kind: 'variable' } },
});
for (const member of httpMembers) {
    delete member.url;
    member.returns = 'table|nil';
    member.returnTypes = ['table|nil', 'string|nil'];
    member.returnShape = httpShape;
}
builtins.set('http', {
    name: 'http',
    kind: 'module',
    description:
        'Owned asynchronous HTTP/HTTPS requests; available through require("http") in the game runtime.',
    members: new Map(httpMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const tcpMembers = functions('', [
    [
        'connect',
        'host, port',
        'Connects to a host and port 1 to 65535, yielding cooperatively. Returns 1 or nil,error.',
    ],
    [
        'bind',
        'host, port',
        'Binds locally; port 0 chooses an ephemeral port. Use "*" for a wildcard address. Yields for DNS. Returns 1 or nil,error.',
    ],
    [
        'listen',
        'backlog?',
        'Starts TCP listening after bind. Backlog defaults to 16, maximum 128. Returns 1 or nil,error.',
    ],
    ['accept', '', 'Waits for a TCP client. Returns a new owned socket or nil,error.'],
    [
        'send',
        'data, first?, last?',
        'Sends a string of at most 1 MiB. Positive one-based indices select a range. Returns last sent index, or nil,error,last sent index.',
    ],
    [
        'receive',
        'pattern?',
        'Receives a byte count, "*l" (default: line without LF/trailing CR), or "*a" (until EOF). Limit 1 MiB. Returns data or nil,error,partial.',
    ],
    [
        'settimeout',
        'seconds',
        'Sets the total I/O deadline from 0 to 60 seconds. Zero polls without waiting. Default 5 seconds. Returns 1 or nil,error.',
    ],
    ['gettimeout', '', 'Returns the configured deadline in seconds, or nil,error after closing.'],
    ['getsockname', '', 'Returns numeric local IP, port and inet/inet6, or nil,error.'],
    ['getpeername', '', 'Returns numeric peer IP, port and inet/inet6, or nil,error.'],
    [
        'shutdown',
        'direction?',
        'Disallows send, receive or both (default). Returns 1 or nil,error.',
    ],
    ['close', '', 'Closes this socket and cancels its pending I/O. Safe to repeat. Returns 1.'],
]);
for (const member of tcpMembers) {
    delete member.url;
    member.returns = 'number|nil';
    member.returnTypes = ['number|nil', 'string|nil'];
}
const tcpShape = {
    type: 'table',
    kind: 'table',
    members: new Map(tcpMembers.map((s) => [s.name, s])),
};
tcpShape.members.get('accept').returns = 'table|nil';
tcpShape.members.get('accept').returnTypes = ['table|nil', 'string|nil'];
// Keep the recursive accepted-socket shape shallow so static inference can copy it safely.
tcpShape.members.get('accept').returnShape = { ...tcpShape, members: new Map(tcpShape.members) };
tcpShape.members.get('accept').returnShape.members.set('accept', {
    ...tcpShape.members.get('accept'),
    returnShape: undefined,
});
tcpShape.members.get('receive').returns = 'string|nil';
tcpShape.members.get('receive').returnTypes = ['string|nil', 'string|nil', 'string|nil'];
tcpShape.members.get('send').returnTypes = ['number|nil', 'string|nil', 'number|nil'];
for (const name of ['getsockname', 'getpeername']) {
    tcpShape.members.get(name).returns = 'string|nil';
    tcpShape.members.get(name).returnTypes = ['string|nil', 'number|string|nil', 'string|nil'];
}
const udpMembers = functions('', [
    [
        'setsockname',
        'host, port',
        'Binds UDP locally. Port 0 chooses an ephemeral port. Returns 1 or nil,error.',
    ],
    [
        'setpeername',
        'host, port',
        'Connects UDP to a peer; no handshake or delivery guarantee. Returns 1 or nil,error.',
    ],
    [
        'send',
        'data',
        'Sends a datagram to the connected peer. Limit 65507 bytes. Returns byte count or nil,error.',
    ],
    [
        'sendto',
        'data, host, port',
        'Sends a datagram to a host (DNS supported) and port. Limit 65507 bytes. Returns byte count or nil,error.',
    ],
    [
        'receive',
        'size?',
        'Receives one datagram; default maximum 8192, up to 65535 bytes. Excess bytes are discarded. Returns data or nil,error.',
    ],
    [
        'receivefrom',
        'size?',
        'Receives one datagram with numeric sender IP and port. Returns data,IP,port or nil,error.',
    ],
]);
for (const member of udpMembers) {
    delete member.url;
    member.returns = member.name.startsWith('receive') ? 'string|nil' : 'number|nil';
    member.returnTypes =
        member.name === 'receivefrom'
            ? ['string|nil', 'string|nil', 'number|nil']
            : [member.returns, 'string|nil'];
}
const udpShape = {
    type: 'table',
    kind: 'table',
    members: new Map(udpMembers.map((s) => [s.name, s])),
};
for (const name of ['settimeout', 'gettimeout', 'getsockname', 'getpeername', 'close'])
    udpShape.members.set(name, { ...tcpShape.members.get(name) });
const socketMembers = functions('socket', [
    [
        'tcp',
        'family?',
        'Creates a run-owned TCP socket. Family is "inet" (default IPv4) or "inet6". Eight sockets maximum per run. Returns socket or nil,error. API 58.',
    ],
    [
        'udp',
        'family?',
        'Creates a run-owned UDP socket. Family is "inet" (default IPv4) or "inet6". Eight sockets maximum per run. Returns socket or nil,error. API 58.',
    ],
    [
        'select',
        'readers?, writers?, timeout?',
        'Waits cooperatively for socket readiness. Dense arrays, up to eight sockets each; timeout 0 to 60 seconds, default 5. Returns readable,writable and optional "timeout", or nil,error. API 58.',
    ],
]);
for (const member of socketMembers) {
    delete member.url;
    member.returns = 'table|nil';
    member.returnTypes = ['table|nil', 'string|nil'];
}
socketMembers[0].returnShape = tcpShape;
socketMembers[1].returnShape = udpShape;
socketMembers[2].returnTypes = ['table|nil', 'table|string|nil', 'string|nil'];
builtins.set('socket', {
    name: 'socket',
    kind: 'module',
    description:
        'Bounded LuaSocket-style TCP/UDP and readiness polling. Available through require("socket"); network waits require managed tasks.',
    members: new Map(socketMembers.map((s) => [s.name.split('.').at(-1), s])),
});
const fsMembers = functions('fs', [
    [
        'readfile',
        'path',
        'Reads a workspace-relative binary file, up to 1 MiB. Returns string or nil,error. API 59.',
    ],
    [
        'writefile',
        'path, content',
        'Atomically replaces a workspace file. Binary string up to 1 MiB. Returns true or nil,error.',
    ],
    [
        'appendfile',
        'path, content',
        'Atomically appends bytes, retaining the old file on failure. Maximum resulting file 1 MiB.',
    ],
    [
        'listfiles',
        'path',
        'Lists immediate entry names in sorted order. Empty path lists the workspace root.',
    ],
    ['createfolder', 'path', 'Creates a single workspace folder; its parent must exist.'],
    [
        'isfile',
        'path',
        'Checks for a file. Returns false when missing, nil,error for invalid/inaccessible paths.',
    ],
    ['isfolder', 'path', 'Checks for a folder. Empty path checks the workspace root.'],
    ['delfile', 'path', 'Deletes a workspace file.'],
    ['delfolder', 'path', 'Deletes an empty folder. Non-recursive.'],
    [
        'rename',
        'path, newPath',
        'Renames a file/folder within the workspace without replacing an existing destination.',
    ],
    ['copyfile', 'source, destination', 'Copies a file without replacing an existing destination.'],
    [
        'stat',
        'path',
        'Returns size for files, Unix created/modified timestamps and type file/folder.',
    ],
]);
for (const member of fsMembers) {
    delete member.url;
    member.returns = ['readfile'].includes(member.name.split('.').at(-1))
        ? 'string|nil'
        : ['listfiles', 'stat'].includes(member.name.split('.').at(-1))
          ? 'table|nil'
          : 'boolean|nil';
    member.returnTypes = [member.returns, 'string|nil'];
}
fsMembers.find((m) => m.name === 'fs.stat').returnShape = tableShape({
    size: 'number|nil',
    created: 'number',
    modified: 'number',
    type: 'string',
});
builtins.set('fs', {
    name: 'fs',
    kind: 'module',
    description:
        'Shared script workspace storage. Managed Execute, API 59. Paths cannot escape the workspace; links and device paths are rejected. Limits: 32 MiB, 512 entries, 8 relative path components.',
    members: new Map(fsMembers.map((m) => [m.name.split('.').at(-1), m])),
});
const configMembers = functions('config', [
    ['get', 'key, default?', 'Returns an isolated JSON-compatible value or the default.'],
    [
        'set',
        'key, value',
        'Sets an isolated JSON-compatible value in memory. Configuration is limited to 64 KiB.',
    ],
    ['has', 'key', 'Checks presence, including false and json.null.'],
    ['remove', 'key', 'Removes a key in memory; returns whether it existed.'],
    ['keys', '', 'Lists keys alphabetically.'],
    ['save', '', 'Atomically persists the active profile. Returns true or nil,error.'],
    [
        'load',
        '',
        'Loads the active profile; missing files initialize empty settings. Failures preserve current settings.',
    ],
    ['reset', '', 'Clears in-memory settings; call save to persist.'],
    [
        'useProfile',
        'name',
        'Loads a named profile. Save or load to resolve unsaved changes before switching. Names: 1 to 64 ASCII letters, digits, underscores or hyphens.',
    ],
    ['currentProfile', '', 'Returns the active profile name; initially default.'],
    ['listProfiles', '', 'Lists default and saved profile names alphabetically.'],
]);
for (const member of configMembers) {
    delete member.url;
    member.returns =
        member.name === 'config.get'
            ? 'any'
            : member.name === 'config.currentProfile'
              ? 'string'
              : ['config.keys', 'config.listProfiles'].includes(member.name)
                ? 'table|nil'
                : 'boolean|nil';
}
builtins.set('config', {
    name: 'config',
    kind: 'module',
    description:
        'Persistent settings scoped to the stable editor document ID, separate from the shared filesystem. Managed Execute, API 59.',
    members: new Map(configMembers.map((m) => [m.name.split('.').at(-1), m])),
});
const packetMembers = functions('packets', [
    [
        'capture',
        'options?',
        'Starts manual capture of the current Minecraft PLAY connection. Options: direction incoming/outgoing/both, ids array, payload boolean (default false). Returns a connection or nil,error. Use poll to drain. API 60.',
    ],
    [
        'poll',
        'limit?',
        'Drains 1 to 64 captured records (default 64) and returns the cumulative dropped count. Requires a manual capture. Returns events,dropped or nil,error.',
    ],
    [
        'on',
        'callback, options?',
        'Observes copied packets on the Lua scheduler, every 50 ms with up to 16 events per batch. Options match capture. Returns a connection or nil,error. Callback and manual capture modes are exclusive.',
    ],
    [
        'filter',
        'options',
        'Installs a synchronous cancellation rule. Optional direction incoming/outgoing/both, id and exact class_name; supplied selectors must all match. Empty options match both directions. Returns a connection or nil,error; disconnect removes it.',
    ],
    [
        'send',
        'id, data, timeout?',
        "Decodes a serverbound PLAY packet from an ID and binary payload, then writes through Minecraft's Netty pipeline and active filters. ID 0 to 2147483647, payload at most 64 KiB, timeout 0.01 to 5 seconds (default 2). Returns true or nil,error after the write future completes. Main/task.spawn only.",
    ],
    [
        'status',
        '',
        'Reports connected, ready, generation, queued, dropped, captured, cancelled and optional error. Current PLAY connection only; filters and observers rebind on reconnect. Returns table or nil,error.',
    ],
    [
        'close',
        '',
        "Removes this run's captures and filters, cancels its pending sends and releases its network handler. Other scripts and mods retain their handlers.",
    ],
]);
const packetEventShape = tableShape({
    direction: 'string',
    state: 'string',
    id: 'number|nil',
    class_name: 'string',
    data: 'string|nil',
    truncated: 'boolean',
    cancelled: 'boolean',
    sequence: 'number',
    time: 'number',
    generation: 'number',
});
for (const member of packetMembers) {
    delete member.url;
    const name = member.name.split('.').at(-1);
    member.returns = name === 'close' ? 'nil' : name === 'send' ? 'boolean|nil' : 'table|nil';
    member.returnTypes = [member.returns, 'string|nil'];
    if (['on', 'capture', 'filter'].includes(name)) member.returnShape = connectionShape;
}
packetMembers.find((m) => m.name === 'packets.poll').returnShape = {
    type: 'table',
    kind: 'table',
    element: packetEventShape,
};
packetMembers.find((m) => m.name === 'packets.poll').returnTypes = [
    'table|nil',
    'number|string|nil',
];
packetMembers.find((m) => m.name === 'packets.status').returnShape = tableShape({
    connected: 'boolean',
    ready: 'boolean',
    generation: 'number',
    queued: 'number',
    dropped: 'number',
    captured: 'number',
    cancelled: 'number',
    error: 'string|nil',
});
const inputMembers = functions('input', [
    [
        'key',
        'key, down',
        'Holds/releases the Minecraft binding for an uppercase LWJGL key name. Requires managed Execute. Returns true when accepted, false for suppressed/not-held input, or nil,error. Holds are cleared on focus loss, GUI/context change, Stop/failure/reload or heartbeat expiry. No OS keystrokes. API 62.',
    ],
    [
        'mouse',
        'button, down',
        'Holds/releases a Minecraft mouse binding (0 left, 1 right, 2 middle; valid 0..15) with the same ownership/focus rules as input.key. Returns boolean or nil,error. API 62.',
    ],
    [
        'cursor',
        '',
        'Copies top-left display-pixel x/y, scaled gui_x/gui_y, width/height and gui_width/gui_height. Available at menus. Returns record or nil,error. Does not move the cursor. API 62.',
    ],
    [
        'release',
        '',
        'Releases all bindings owned by this run and returns their count, or nil,error. Restores physical input and other scripts? holds. API 62.',
    ],
]);
for (const member of inputMembers) {
    delete member.url;
    member.returns =
        member.name === 'input.cursor'
            ? 'table|nil'
            : member.name === 'input.release'
              ? 'number|nil'
              : 'boolean|nil';
}
inputMembers.find((m) => m.name === 'input.cursor').returnShape = tableShape({
    x: 'number',
    y: 'number',
    gui_x: 'number',
    gui_y: 'number',
    width: 'number',
    height: 'number',
    gui_width: 'number',
    gui_height: 'number',
});
builtins.set('input', {
    name: 'input',
    kind: 'module',
    description:
        'Owned Minecraft binding holds and cursor snapshots. Existing mc and catfood APIs read physical input and deliver callbacks. API 62.',
    members: new Map(inputMembers.map((m) => [m.name.split('.').at(-1), m])),
});
const dataMembers = functions('data', [
    [
        'base64_encode',
        'value, url_safe?',
        'Encodes binary data using canonical padded Base64; url_safe true selects the URL-safe alphabet. Up to 1 MiB decoded data. API 62.',
    ],
    [
        'base64_decode',
        'value, url_safe?',
        'Decodes canonical padded Base64 to binary. Rejects invalid characters, mixed alphabets, whitespace and nonzero padding bits. API 62.',
    ],
    ['hex_encode', 'value', 'Encodes binary data as lowercase hexadecimal. Up to 1 MiB. API 62.'],
    [
        'hex_decode',
        'value',
        'Decodes an even number of hexadecimal characters (either case) to binary. No separators or prefix. Up to 1 MiB decoded. API 62.',
    ],
    [
        'url_encode',
        'value',
        'Percent-encodes a URI component using RFC 3986 unreserved bytes. Spaces become %20. Binary-safe, up to 1 MiB. API 62.',
    ],
    [
        'url_decode',
        'value',
        'Decodes percent escapes to binary, preserving literal plus signs. Rejects incomplete/invalid escapes. Up to 1 MiB decoded. API 62.',
    ],
    [
        'hash',
        'algorithm, value, raw?',
        'Windows hash: sha256, sha512, sha1 or md5. Returns lowercase hex, or binary when raw=true; nil,error on provider failure. Legacy sha1/md5 are for compatibility. Up to 1 MiB. API 62.',
    ],
    [
        'hmac',
        'algorithm, key, value, raw?',
        'HMAC sha256/sha512, returning lowercase hex or binary when raw=true; nil,error on provider failure. Key/data each up to 1 MiB. API 62.',
    ],
    [
        'random_bytes',
        'count',
        'Returns 0..65536 cryptographically random binary bytes from Windows, or nil,error on provider failure. API 62.',
    ],
]);
for (const member of dataMembers) {
    delete member.url;
    member.returns = ['data.hash', 'data.hmac', 'data.random_bytes'].includes(member.name)
        ? 'string|nil'
        : 'string';
}
builtins.set('data', {
    name: 'data',
    kind: 'module',
    description:
        'Binary encodings, hashes, HMAC and secure random bytes. Independent of Minecraft, API 62.',
    members: new Map(dataMembers.map((m) => [m.name.split('.').at(-1), m])),
});
const resourceShape = tableShape({ registry_name: 'string', id: 'number|nil', name: 'string|nil' });
const registryMembers = functions('registry', [
    [
        'get',
        'kind, identifier',
        'Looks up an exact namespaced identifier in the loaded items, blocks, sounds, effects or enchantments registry. Returns a copied record, nil for missing, or nil,error when unavailable. API 61.',
    ],
    [
        'list',
        'kind, prefix?, limit?, offset?',
        'Lists loaded registry entries in identifier order, including mods. Optional literal prefix, limit 1..256 (default 128), zero-based offset 0..65536. Returns records,total_matching or nil,error. API 61.',
    ],
]);
registryMembers[0].returnShape = resourceShape;
registryMembers[0].returnTypes = ['table|nil', 'string|nil'];
registryMembers[1].returnShape = { type: 'table', kind: 'table', element: resourceShape };
registryMembers[1].returnTypes = ['table|nil', 'number|string'];
builtins.set('registry', {
    name: 'registry',
    kind: 'module',
    description:
        'Loaded Minecraft resource registries. IDs and unlocalized names are absent for sound events. Client-thread snapshots, API 61.',
    members: new Map(registryMembers.map((m) => [m.name.split('.').at(-1), m])),
});
const soundMembers = functions('sound', [
    [
        'play',
        'identifier, volume?, pitch?',
        'Plays a registered game sound locally with no distance attenuation. Volume 0..1 (default 1), pitch 0.5..2 (default 1). Returns an owned handle or nil,error. At most 32 active and 20 starts/second. Keeps the run alive while playing; Stop/failure/reload stops owned sounds. Managed Execute, API 61.',
    ],
    [
        'stop',
        'handle',
        'Stops only the supplied sound from this run. Returns true, false if already finished/stopped, or nil,error. API 61.',
    ],
    [
        'is_playing',
        'handle',
        'Returns whether this owned sound is playing (includes a 250 ms startup grace), or nil,error. API 61.',
    ],
]);
for (const m of soundMembers)
    m.returnTypes = [m.name === 'sound.play' ? 'table|nil' : 'boolean|nil', 'string|nil'];
builtins.set('sound', {
    name: 'sound',
    kind: 'module',
    description: 'Script-owned local game audio using Minecraft settings. API 61.',
    members: new Map(soundMembers.map((m) => [m.name.split('.').at(-1), m])),
});
builtins.set('packets', {
    name: 'packets',
    kind: 'module',
    description:
        'Minecraft 1.8.9 PLAY packet capture, serverbound sends and synchronous cancellation rules. Managed Execute, API 60. Script-owned cleanup; no Lua calls on Netty threads.',
    members: new Map(packetMembers.map((m) => [m.name.split('.').at(-1), m])),
});
for (const [name, symbol] of builtins.get('bit').members)
    symbol.returns = name === 'tohex' ? 'string' : 'number';
for (const name of ['tostring', 'type']) builtins.get(name).returns = 'string';
for (const [name, symbol] of builtins.get('math').members)
    if (symbol.kind === 'function' && name !== 'randomseed') symbol.returns = 'number';
for (const name of ['sub', 'lower', 'upper', 'reverse', 'rep', 'format', 'char', 'gsub'])
    builtins.get('string').members.get(name).returns = 'string';
builtins.get('string').members.get('len').returns = 'number';
builtins.get('table').members.get('concat').returns = 'string';
for (const name of ['getn', 'maxn']) builtins.get('table').members.get(name).returns = 'number';
builtins.get('table').members.get('move').returns = 'table';
builtins.get('rawequal').returns = 'boolean';
builtins.get('coroutine').members.get('create').returns = 'thread';
builtins.get('coroutine').members.get('status').returns = 'string';
builtins.get('coroutine').members.get('isyieldable').returns = 'boolean';
for (const name of ['modf', 'frexp'])
    builtins.get('math').members.get(name).returnTypes = ['number', 'number'];
builtins.get('string').members.get('gsub').returnTypes = ['string', 'number'];
for (const name of ['pcall', 'xpcall']) {
    builtins.get(name).returns = 'boolean';
    builtins.get(name).returnTypes = ['boolean', 'any'];
}
builtins.get('coroutine').members.get('resume').returns = 'boolean';
builtins.get('coroutine').members.get('resume').returnTypes = ['boolean', 'any'];

export function maskLua(source) {
    const text = source.split(''),
        regions = [];
    const longOpen = (index) =>
        source[index] === '[' ? /^\[(=*)\[/.exec(source.slice(index, index + 80)) : null;
    const blank = (start, end, incomplete = false) => {
        regions.push({ start, end, incomplete });
        for (let i = start; i < end; i++) if (text[i] !== '\n' && text[i] !== '\r') text[i] = ' ';
    };
    for (let i = 0; i < source.length; ) {
        const start = i,
            comment = source.startsWith('--', i);
        if (comment) i += 2;
        const long = longOpen(i);
        if (long) {
            const close = ']' + long[1] + ']',
                end = source.indexOf(close, i + long[0].length);
            i = end < 0 ? source.length : end + close.length;
            blank(start, i, end < 0);
            continue;
        }
        if (comment) {
            const end = source.indexOf('\n', i);
            i = end < 0 ? source.length : end;
            blank(start, i, end < 0);
            continue;
        }
        if (source[i] === '"' || source[i] === "'") {
            const quote = source[i++];
            let closed = false;
            while (i < source.length) {
                if (source[i] === '\\') {
                    i += 2;
                    continue;
                }
                if (source[i++] === quote) {
                    closed = true;
                    break;
                }
            }
            i = Math.min(i, source.length);
            blank(start, i, !closed);
            continue;
        }
        i++;
    }
    return { masked: text.join(''), regions };
}
const insideNonCode = (lex, offset) =>
    lex.regions.some(
        (r) => offset > r.start && (offset < r.end || (r.incomplete && offset === r.end)),
    );

const options = {
    luaVersion: 'LuaJIT',
    ranges: true,
    locations: true,
    scope: true,
    comments: true,
};
function parse(source) {
    try {
        return luaparse.parse(source, options);
    } catch {
        return null;
    }
}
function partialAst(source, offset) {
    const start = source.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
    const masked = maskLua(source).masked;
    const cuts = [];
    for (
        let i = masked.lastIndexOf(';', offset - 1);
        i >= start && cuts.length < 4;
        i = masked.lastIndexOf(';', i - 1)
    ) {
        cuts.push(i + 1);
        if (i === 0) break;
    }
    cuts.push(start);
    // shortcut: recover completed statements before the cursor, upgrade to a tolerant parser for arbitrary incomplete expressions.
    for (const cut of cuts)
        for (let count = 0; count <= 12; count++) {
            const prefix = source.slice(0, cut) + '\n';
            const ast = parse(prefix + 'end\n'.repeat(count));
            if (ast) return { ast, cut };
            const repeat = parse(prefix + 'until true\n' + 'end\n'.repeat(count));
            if (repeat) return { ast: repeat, cut };
        }
    return null;
}
const valueType = (node) =>
    ({
        NumericLiteral: 'number',
        StringLiteral: 'string',
        BooleanLiteral: 'boolean',
        NilLiteral: 'nil',
        TableConstructorExpression: 'table',
        FunctionDeclaration: 'function',
    })[node?.type] || 'value';
const paramsFor = (node) => [
    ...(node?.identifier?.indexer === ':' ? ['self'] : []),
    ...(node?.parameters || []).map((p) => p.name || '...'),
];
const literalKey = (node) =>
    node?.type === 'StringLiteral' ? /^(['"])([A-Za-z_]\w*)\1$/.exec(node.raw)?.[2] : undefined;
function memberPath(node) {
    if (node?.type === 'Identifier') return node.name;
    if (
        node?.type === 'MemberExpression' ||
        (node?.type === 'IndexExpression' && literalKey(node.index))
    ) {
        const base = memberPath(node.base);
        return base ? base + '.' + (node.identifier?.name || literalKey(node.index)) : '';
    }
    return '';
}
const docTypes = new Set([
    'string',
    'number',
    'boolean',
    'table',
    'thread',
    'function',
    'userdata',
    'nil',
    'any',
]);
function commentDoc(source, node) {
    const lineStart = source.lastIndexOf('\n', Math.max(0, node.range[0] - 1)) + 1;
    const lines = source.slice(Math.max(0, lineStart - 900), lineStart).split('\n');
    if (!lines.at(-1)?.trim()) lines.pop();
    const docs = [];
    for (let i = lines.length - 1; i >= 0 && docs.length < 16; i--) {
        const m = /^\s*--+\s?(.*)$/.exec(lines[i]);
        if (!m) break;
        docs.unshift(m[1].trim());
    }
    const result = { params: Object.create(null), returnTypes: [], description: '' },
        description = [];
    for (const line of docs) {
        const param = /^@param\s+([A-Za-z_]\w*)\s+(\w+)(?:\s+(.*))?$/.exec(line);
        const annotation = /^@type\s+(\w+)(?:\s+(.*))?$/.exec(line);
        const returns = /^@return\s+(\w+(?:\s*,\s*\w+)*)(?:\s+.*)?$/
            .exec(line)?.[1]
            .split(/\s*,\s*/);
        if (param && docTypes.has(param[2]))
            result.params[param[1]] = { type: param[2], description: param[3] };
        else if (annotation && docTypes.has(annotation[1])) result.type = annotation[1];
        else if (returns?.every((type) => docTypes.has(type))) result.returnTypes.push(...returns);
        else description.push(line);
    }
    result.description = description.join('\n').slice(0, 500);
    return result;
}
function defineSymbol(name, node, scope, visibleFrom, value, source, kind, infer, readDocs = true) {
    if (!name || !node?.loc) return null;
    const docs = readDocs && kind !== 'parameter' ? commentDoc(source, node) : {};
    const inferred = infer?.(value),
        type =
            docs.type ||
            inferred?.type ||
            (inferred?.kind === 'module'
                ? 'table'
                : inferred?.kind === 'function'
                  ? 'function'
                  : valueType(value));
    const symbol = {
        name,
        kind:
            kind ||
            (inferred?.kind === 'module' && type === 'table'
                ? 'module'
                : type === 'function'
                  ? 'function'
                  : type === 'table'
                    ? 'table'
                    : 'variable'),
        type,
        params: type === 'function' ? inferred?.params || paramsFor(value) : undefined,
        location: node.loc,
        range: node.range,
        scope,
        visibleFrom,
        description: docs.description || undefined,
    };
    if (inferred) {
        symbol.description ||= inferred.description;
        symbol.url = inferred.url;
        symbol.returns = inferred.returns;
        symbol.returnTypes = inferred.returnTypes;
        symbol.returnShape = inferred.returnShape;
        symbol.element = inferred.element;
        symbol.parameterDocs = inferred.parameterDocs;
        if (inferred.members && (type === 'table' || type === 'userdata')) {
            symbol.members = new Map(inferred.members);
            symbol.inferredMembers = true;
        }
    } else if (type === 'table') {
        symbol.members = new Map();
        for (const field of value?.fields || []) {
            const name =
                field.type === 'TableKeyString'
                    ? field.key.name
                    : field.type === 'TableKey'
                      ? literalKey(field.key)
                      : undefined;
            if (!name) continue;
            const member = defineSymbol(
                name,
                field.key,
                scope,
                visibleFrom,
                field.value,
                source,
                undefined,
                infer,
                field.key.loc.start.line > value.loc.start.line,
            );
            if (member) symbol.members.set(member.name, member);
        }
    }
    if (symbol.params) {
        if (docs.returnTypes?.length) {
            symbol.returns = docs.returnTypes[0];
            symbol.returnTypes = docs.returnTypes;
        }
        if (docs.params && Object.keys(docs.params).length) symbol.parameterDocs = docs.params;
    }
    return symbol;
}
export function analyzeLua(source, offset = source.length) {
    const lex = maskLua(source);
    if (source.length > 256000) return { symbols: [], lex };
    let ast = parse(source),
        cut = null;
    const complete = Boolean(ast);
    if (!ast) {
        const recovered = partialAst(source, offset);
        if (recovered) {
            ast = recovered.ast;
            cut = recovered.cut;
        }
    }
    if (!ast) return { symbols: [], lex };
    const symbols = [],
        root = { start: 0, end: source.length + 1, depth: 0 };
    const scopeFor = (node, parent, end = node.range[1]) => ({
        start: node.range[0],
        end: cut !== null && end >= cut ? source.length + 1 : end,
        depth: parent.depth + 1,
    });
    const callTypes = (value) => {
        if (
            !['CallExpression', 'StringCallExpression', 'TableCallExpression'].includes(value?.type)
        )
            return;
        const callee = memberPath(value.base),
            symbol = callee && resolveLuaSymbol({ symbols }, value.range[0], callee);
        return symbol?.returnTypes || (symbol?.returns ? [symbol.returns] : undefined);
    };
    const initializer = (node, index) => {
        if (index < node.init.length) return node.init[index];
        const last = node.init.at(-1);
        if (
            !last ||
            ![
                'CallExpression',
                'StringCallExpression',
                'TableCallExpression',
                'VarargLiteral',
            ].includes(last.type) ||
            lex.masked.slice(last.range[1], node.range[1]).includes(')')
        )
            return { type: 'InferredResult', typeHint: 'nil' };
        const typeHint = callTypes(last)?.[index - node.init.length + 1];
        if (typeHint) return { type: 'InferredResult', typeHint };
    };
    const infer = (value) => {
        if (value?.type === 'InferredResult') return { type: value.typeHint, kind: 'variable' };
        if (!value?.range) return;
        const at = value.range[0],
            path = memberPath(value);
        if (path) return resolveLuaSymbol({ symbols }, at, path);
        if (value.type === 'IndexExpression' && value.index.type === 'NumericLiteral')
            return infer(value.base)?.element;
        if (value.type === 'MemberExpression')
            return infer(value.base)?.members?.get(value.identifier.name);
        if (
            ['CallExpression', 'StringCallExpression', 'TableCallExpression'].includes(value.type)
        ) {
            const callee = memberPath(value.base);
            let shape = callee && resolveLuaSymbol({ symbols }, at, callee)?.returnShape;
            const moduleArgument = value.arguments?.[0] || value.argument;
            const moduleName = literalKey(moduleArgument);
            if (
                callee === 'require' &&
                [
                    'http',
                    'socket',
                    'fs',
                    'config',
                    'packets',
                    'registry',
                    'sound',
                    'data',
                    'input',
                    'compression',
                    'events',
                ].includes(moduleName)
            )
                shape = { ...builtins.get(moduleName), type: 'table', kind: 'table' };
            if (shape) {
                const copy = (value) => ({
                    ...value,
                    members: value.members
                        ? new Map([...value.members].map(([name, field]) => [name, copy(field)]))
                        : undefined,
                    element: value.element ? copy(value.element) : undefined,
                });
                return copy(shape);
            }
        }
        const result = callTypes(value)?.[0];
        if (result) return { type: result, kind: 'variable' };
    };
    const add = (name, node, scope, from, value, kind) => {
        const symbol = defineSymbol(name, node, scope, from, value, source, kind, infer);
        if (symbol) symbols.push(symbol);
        return symbol;
    };
    const attachMember = (node, value, scope, from) => {
        const path = memberPath(node).split('.');
        if (path.length < 2) return;
        const base = visibleSymbols({ symbols }, from).find((symbol) => symbol.name === path[0]);
        let owner = base;
        for (const segment of path.slice(1, -1)) owner = owner?.members?.get(segment);
        if (owner?.kind === 'table') {
            const name = path.at(-1),
                member = defineSymbol(
                    name,
                    node.identifier || node.index || node,
                    scope,
                    from,
                    value,
                    source,
                    undefined,
                    infer,
                );
            if (member) (owner.members ??= new Map()).set(name, member);
            return owner;
        }
    };
    const walk = (node, scope) => {
        if (!node || !node.type || !node.range) return;
        const body = (child, childScope) => {
            for (const statement of child.body || []) walk(statement, childScope);
        };
        switch (node.type) {
            case 'LocalStatement':
                for (const init of node.init || []) walk(init, scope);
                node.variables.forEach((v, i) =>
                    add(v.name, v, scope, node.range[1], initializer(node, i)),
                );
                return;
            case 'AssignmentStatement':
                for (const init of node.init || []) walk(init, scope);
                node.variables.forEach((v, i) => {
                    if (v.type === 'Identifier' && !v.isLocal)
                        add(v.name, v, root, node.range[1], initializer(node, i));
                    else if (v.type === 'Identifier') {
                        const previous = visibleSymbols({ symbols }, v.range[0]).find(
                            (s) => s.name === v.name,
                        );
                        // Only infer straight-line assignments in the declaration's block.
                        if (previous?.scope === scope) {
                            const updated = add(
                                v.name,
                                { loc: previous.location, range: previous.range },
                                scope,
                                node.range[1],
                                initializer(node, i),
                                previous.kind === 'parameter' ? 'parameter' : undefined,
                            );
                            if (updated) updated.assignment = true;
                        }
                    } else if (v.type === 'MemberExpression' || v.type === 'IndexExpression')
                        attachMember(v, initializer(node, i), scope, node.range[1]);
                });
                return;
            case 'FunctionDeclaration': {
                let owner;
                if (node.identifier?.type === 'Identifier')
                    add(
                        node.identifier.name,
                        node.identifier,
                        node.isLocal ? scope : root,
                        node.identifier.range[0],
                        node,
                        'function',
                    );
                else if (node.identifier?.type === 'MemberExpression')
                    owner = attachMember(node.identifier, node, scope, node.identifier.range[0]);
                const child = scopeFor(node, scope);
                if (node.identifier?.indexer === ':') {
                    const self = add(
                        'self',
                        node.identifier,
                        child,
                        node.identifier.range[1],
                        null,
                        'parameter',
                    );
                    if (self && owner) {
                        self.type = owner.type;
                        self.members = owner.members;
                    }
                }
                const docs = commentDoc(source, node);
                for (const param of node.parameters || [])
                    if (param.name) {
                        const symbol = add(
                                param.name,
                                param,
                                child,
                                param.range[0],
                                null,
                                'parameter',
                            ),
                            annotation = docs.params[param.name];
                        if (symbol && annotation) {
                            symbol.type = annotation.type;
                            symbol.description = annotation.description;
                        }
                    }
                body(node, child);
                return;
            }
            case 'IfStatement':
                node.clauses.forEach((clause, index) => {
                    walk(clause.condition, scope);
                    body(
                        clause,
                        scopeFor(clause, scope, node.clauses[index + 1]?.range[0] ?? node.range[1]),
                    );
                });
                return;
            case 'ForNumericStatement':
            case 'ForGenericStatement': {
                for (const expr of [node.start, node.end, node.step, ...(node.iterators || [])])
                    walk(expr, scope);
                const child = scopeFor(node, scope);
                for (const variable of node.variables || [node.variable])
                    if (variable?.name)
                        add(variable.name, variable, child, variable.range[0], null);
                body(node, child);
                return;
            }
            case 'WhileStatement':
            case 'DoStatement': {
                walk(node.condition, scope);
                body(node, scopeFor(node, scope));
                return;
            }
            case 'RepeatStatement': {
                const child = scopeFor(node, scope);
                body(node, child);
                walk(node.condition, child);
                return;
            }
            default:
                for (const [key, value] of Object.entries(node)) {
                    if (['loc', 'range', 'comments', 'globals', 'identifier'].includes(key))
                        continue;
                    if (Array.isArray(value)) for (const child of value) walk(child, scope);
                    else if (value && typeof value === 'object') walk(value, scope);
                }
        }
    };
    for (const node of ast.body) walk(node, root);
    return { symbols, lex, complete };
}
export function visibleSymbols(analysis, offset) {
    const map = new Map();
    for (const symbol of analysis.symbols) {
        if (
            offset < symbol.visibleFrom ||
            offset < symbol.scope.start ||
            offset >= symbol.scope.end
        )
            continue;
        const old = map.get(symbol.name);
        if (
            !old ||
            symbol.scope.depth > old.scope.depth ||
            (symbol.scope.depth === old.scope.depth && symbol.visibleFrom >= old.visibleFrom)
        )
            map.set(symbol.name, symbol);
    }
    return [...map.values()];
}
function resolveBase(analysis, offset, name) {
    return visibleSymbols(analysis, offset).find((s) => s.name === name) || builtins.get(name);
}
export function resolveLuaSymbol(analysis, offset, name) {
    const normalized = name.replace(/:/g, '.'),
        parts = normalized.split('.');
    const declaration =
        parts.length === 1
            ? analysis.symbols.find(
                  (s) => s.name === name && offset >= s.range[0] && offset < s.range[1],
              )
            : undefined;
    let symbol = declaration || resolveBase(analysis, offset, parts[0]);
    for (const part of parts.slice(1)) {
        if (symbol?.type === 'string') symbol = builtins.get('string').members.get(part);
        else symbol = symbol?.members?.get(part);
    }
    if (symbol && name.includes(':') && symbol.params)
        return { ...symbol, name, params: symbol.params.slice(1) };
    return symbol;
}
export function completionSymbols(analysis, offset, qualifier = null) {
    if (qualifier) {
        const owner = resolveLuaSymbol(analysis, offset, qualifier.replace(/[.:]$/, ''));
        if (owner?.type === 'string')
            return [...builtins.get('string').members.entries()].map(([label, symbol]) => ({
                label,
                symbol: resolveLuaSymbol(analysis, offset, qualifier + label) || symbol,
            }));
        return [...(owner?.members || [])]
            .filter(
                ([, symbol]) => !symbol.deprecated && (!qualifier.endsWith(':') || symbol.params),
            )
            .map(([label, symbol]) => ({
                label,
                symbol: resolveLuaSymbol(analysis, offset, qualifier + label) || symbol,
            }));
    }
    const local = visibleSymbols(analysis, offset),
        names = new Set(local.map((s) => s.name));
    return [...local, ...[...builtins.values()].filter((s) => !names.has(s.name))].map(
        (symbol) => ({ label: symbol.name, symbol }),
    );
}
export function findLuaCall(lex, offset) {
    const text = lex.masked,
        stack = [];
    for (let i = 0; i < offset; i++) {
        const c = text[i];
        if ('([{'.includes(c)) {
            const before = c === '(' ? text.slice(Math.max(0, i - 180), i) : '';
            const match = c === '(' ? /([A-Za-z_]\w*(?:[.:][A-Za-z_]\w*)*)\s*$/.exec(before) : null;
            const name =
                match && !/\bfunction\s*$/.test(before.slice(0, match.index)) ? match[1] : null;
            stack.push({ char: c, name, offset: i, commas: 0 });
        } else if (')]}'.includes(c)) {
            const top = stack.at(-1);
            if (top && '([{'.indexOf(top.char) === ')]}'.indexOf(c)) stack.pop();
        } else if (c === ',' && stack.at(-1)?.char === '(') stack.at(-1).commas++;
    }
    return [...stack].reverse().find((c) => c.char === '(' && c.name) || null;
}
const parameterLabels = (symbol) =>
    symbol.params.map((name) =>
        symbol.parameterDocs?.[name] ? name + ': ' + symbol.parameterDocs[name].type : name,
    );
const signatureLabel = (symbol) =>
    symbol.params
        ? symbol.name +
          '(' +
          parameterLabels(symbol).join(', ') +
          ')' +
          (symbol.returns ? ': ' + (symbol.returnTypes || [symbol.returns]).join(', ') : '')
        : symbol.name + (symbol.type ? ': ' + symbol.type : '');
function docMarkdown(symbol) {
    const location = symbol.location ? 'Defined at line ' + symbol.location.start.line + '.' : '';
    return {
        value: [
            symbol.description,
            location,
            symbol.url ? '[Lua reference](' + symbol.url + ')' : '',
        ]
            .filter(Boolean)
            .join('\n\n'),
        isTrusted: false,
    };
}
function nameAt(model, position) {
    const word = model.getWordAtPosition(position);
    if (!word) return null;
    const prefix = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
    const qualifier = /([A-Za-z_]\w*(?:[.:][A-Za-z_]\w*)*[.:])$/.exec(prefix)?.[1] || '';
    return {
        name: qualifier + word.word,
        range: {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
        },
    };
}
export function registerLuaIntelligence(monaco) {
    const cache = new WeakMap();
    const get = (model, position) => {
        const offset = model.getOffsetAt(position),
            version = model.getVersionId();
        let c = cache.get(model);
        if (!c || c.version !== version) {
            c = {
                version,
                analysis: analyzeLua(model.getValue(), offset),
                line: position.lineNumber,
            };
            cache.set(model, c);
        } else if (!c.analysis.complete && c.line !== position.lineNumber) {
            c.analysis = analyzeLua(model.getValue(), offset);
            c.line = position.lineNumber;
        }
        return { analysis: c.analysis, offset };
    };
    const kinds = {
        function: monaco.languages.CompletionItemKind.Function,
        parameter: monaco.languages.CompletionItemKind.Variable,
        variable: monaco.languages.CompletionItemKind.Variable,
        table: monaco.languages.CompletionItemKind.Struct,
        module: monaco.languages.CompletionItemKind.Module,
    };
    const completions = {
        triggerCharacters: ['.', ':'],
        provideCompletionItems(model, position) {
            const { analysis, offset } = get(model, position);
            if (insideNonCode(analysis.lex, offset)) return { suggestions: [] };
            const word = model.getWordUntilPosition(position),
                prefix = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
            const qualifier = /([A-Za-z_]\w*(?:[.:][A-Za-z_]\w*)*[.:])$/.exec(prefix)?.[1] || null;
            const range = new monaco.Range(
                position.lineNumber,
                word.startColumn,
                position.lineNumber,
                word.endColumn,
            );
            return {
                suggestions: completionSymbols(analysis, offset, qualifier).map(
                    ({ label, symbol }) => ({
                        label,
                        insertText: label,
                        range,
                        kind: kinds[symbol.kind] ?? kinds.variable,
                        detail: signatureLabel(symbol),
                        documentation: docMarkdown(symbol),
                        sortText: (symbol.location ? '0' : '1') + label,
                    }),
                ),
            };
        },
    };
    const hover = {
        provideHover(model, position) {
            const { analysis, offset } = get(model, position),
                word = nameAt(model, position);
            if (!word || insideNonCode(analysis.lex, offset)) return null;
            const symbol = resolveLuaSymbol(analysis, offset, word.name);
            if (!symbol) return null;
            return {
                range: word.range,
                contents: [
                    {
                        value: '\`\`\`lua\n' + signatureLabel(symbol) + '\n\`\`\`',
                        isTrusted: false,
                    },
                    docMarkdown(symbol),
                ],
            };
        },
    };
    const definitions = {
        provideDefinition(model, position) {
            const { analysis, offset } = get(model, position),
                word = nameAt(model, position);
            if (!word || insideNonCode(analysis.lex, offset)) return null;
            const symbol = resolveLuaSymbol(analysis, offset, word.name),
                loc = symbol?.location;
            return loc
                ? {
                      uri: model.uri,
                      range: new monaco.Range(
                          loc.start.line,
                          loc.start.column + 1,
                          loc.end.line,
                          loc.end.column + 1,
                      ),
                  }
                : null;
        },
    };
    const signature = {
        signatureHelpTriggerCharacters: ['(', ','],
        signatureHelpRetriggerCharacters: [',', ')'],
        provideSignatureHelp(model, position) {
            const { analysis, offset } = get(model, position),
                call = findLuaCall(analysis.lex, offset);
            if (!call) return null;
            const symbol = resolveLuaSymbol(analysis, call.offset, call.name);
            if (!symbol?.params) return null;
            return {
                value: {
                    signatures: [
                        {
                            label: signatureLabel(symbol),
                            documentation: docMarkdown(symbol),
                            parameters: parameterLabels(symbol).map((label, i) => ({
                                label,
                                documentation:
                                    symbol.parameterDocs?.[symbol.params[i]]?.description,
                            })),
                        },
                    ],
                    activeSignature: 0,
                    activeParameter: Math.max(0, Math.min(call.commas, symbol.params.length - 1)),
                },
                dispose() {},
            };
        },
    };
    monaco.languages.registerCompletionItemProvider('lua', completions);
    monaco.languages.registerHoverProvider('lua', hover);
    monaco.languages.registerDefinitionProvider('lua', definitions);
    monaco.languages.registerSignatureHelpProvider('lua', signature);
    return { completions, hover, definitions, signature };
}
