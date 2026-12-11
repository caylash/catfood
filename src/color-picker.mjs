export function normalizeHex(value) {
    if (typeof value !== 'string') return null;
    let digits = value.trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(digits)) digits = [...digits].map((c) => c + c).join('');
    return /^[0-9a-f]{6}$/i.test(digits) ? '#' + digits.toLowerCase() : null;
}

export function parsePickerHex(value, allowAlpha = false) {
    const hex = normalizeHex(value);
    if (hex) return { hex, alpha: 1, explicitAlpha: false };
    if (!allowAlpha || typeof value !== 'string') return null;
    let digits = value.trim().replace(/^#/, '');
    if (/^[0-9a-f]{4}$/i.test(digits)) digits = [...digits].map((c) => c + c).join('');
    if (!/^[0-9a-f]{8}$/i.test(digits)) return null;
    return {
        hex: '#' + digits.slice(0, 6).toLowerCase(),
        alpha: parseInt(digits.slice(6), 16) / 255,
        explicitAlpha: true,
    };
}

export function hexToHsv(hex) {
    const [r, g, b] = normalizeHex(hex)
        .slice(1)
        .match(/../g)
        .map((c) => parseInt(c, 16) / 255);
    const v = Math.max(r, g, b),
        d = v - Math.min(r, g, b);
    let h = 0;
    if (d) h = 60 * (v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return { h: (h + 360) % 360, s: v ? d / v : 0, v };
}

export function hsvToHex(h, s, v) {
    const hue = ((h % 360) + 360) % 360;
    const c = v * s,
        x = c * (1 - Math.abs(((hue / 60) % 2) - 1)),
        m = v - c;
    const rgb = [
        [c, x, 0],
        [x, c, 0],
        [0, c, x],
        [0, x, c],
        [x, 0, c],
        [c, 0, x],
    ][Math.floor(hue / 60)];
    return (
        '#' +
        rgb
            .map((n) =>
                Math.round((n + m) * 255)
                    .toString(16)
                    .padStart(2, '0'),
            )
            .join('')
    );
}
