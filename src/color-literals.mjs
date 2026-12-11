import { maskLua } from './lua-intelligence.mjs';

const MAX_SOURCE_LENGTH = 2 * 1024 * 1024;
const MAX_LITERALS = 1000;

const hexPattern = /^(#[\da-f]{3}|#[\da-f]{4}|#[\da-f]{6}|#[\da-f]{8}|0x[\da-f]{6}|0x[\da-f]{8})$/i;
export function parseColorLiteral(text) {
    if (typeof text !== 'string' || !hexPattern.test(text)) return null;
    const numeric = text[0] !== '#',
        digits = text.slice(numeric ? 2 : 1);
    const expanded = digits.length < 5 ? [...digits].map((c) => c + c).join('') : digits;
    const rgba =
        numeric && expanded.length === 8 ? expanded.slice(2) + expanded.slice(0, 2) : expanded;
    const channel = (offset) => parseInt(rgba.slice(offset, offset + 2), 16) / 255;
    return {
        red: channel(0),
        green: channel(2),
        blue: channel(4),
        alpha: rgba.length === 8 ? channel(6) : 1,
    };
}
export function formatColorLiteral(original, color) {
    if (!parseColorLiteral(original)) return null;
    if (!color || ![color.red, color.green, color.blue, color.alpha].every(Number.isFinite)) {
        return null;
    }
    const numeric = original[0] !== '#',
        digits = original.slice(numeric ? 2 : 1);
    const byte = (value) =>
        Math.max(0, Math.min(255, Math.round(value * 255)))
            .toString(16)
            .padStart(2, '0');
    const rgb = [color.red, color.green, color.blue].map(byte).join(''),
        alpha = byte(color.alpha);
    const explicitAlpha = digits.length === 4 || digits.length === 8;
    let next = numeric
        ? explicitAlpha || alpha !== 'ff'
            ? alpha + rgb
            : rgb
        : rgb + (explicitAlpha || alpha !== 'ff' ? alpha : '');
    if (
        !numeric &&
        digits.length < 5 &&
        /^([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3(?:([0-9a-f])\4)?$/.test(next)
    ) {
        next = next
            .match(/../g)
            .map((pair) => pair[0])
            .join('');
    }
    if (!/[a-f]/.test(digits) || /[A-F]/.test(digits)) next = next.toUpperCase();
    return original.slice(0, numeric ? 2 : 1) + next;
}
export function scanColorLiterals(source, language) {
    if (source.length > MAX_SOURCE_LENGTH) return [];
    const colors = [];
    const add = (text, start) => {
        const color = parseColorLiteral(text);
        if (color) colors.push({ start, end: start + text.length, color });
    };
    if (language === 'lua') {
        const lex = maskLua(source);
        for (const region of lex.regions) {
            if (colors.length >= MAX_LITERALS) break;
            if (region.incomplete) continue;
            const raw = source.slice(region.start, region.end);
            const match = /^(["'])(#[0-9a-fA-F]{3,8})\1$/.exec(raw);
            if (match) add(match[2], region.start + 1);
        }
        for (const match of lex.masked.matchAll(
            /(?<![\w.])0[xX][\da-fA-F]{6}(?:[\da-fA-F]{2})?(?![\w.])/g,
        )) {
            if (colors.length >= MAX_LITERALS) break;
            add(match[0], match.index);
        }
    } else if (language === 'json') {
        const propertySeparator = /\s*:/y;
        for (const match of source.matchAll(/"(?:\\[\s\S]|[^"\\])*"/g)) {
            if (colors.length >= MAX_LITERALS) break;
            if (!/^"#[0-9a-fA-F]{3,8}"$/.test(match[0])) continue;
            propertySeparator.lastIndex = match.index + match[0].length;
            if (propertySeparator.test(source)) continue;
            add(match[0].slice(1, -1), match.index + 1);
        }
    }
    return colors.sort((a, b) => a.start - b.start);
}
export function registerColorLiterals(monaco) {
    const provider = {
        provideDocumentColors(model) {
            return scanColorLiterals(model.getValue(), model.getLanguageId()).map((literal) => ({
                range: monaco.Range.fromPositions(
                    model.getPositionAt(literal.start),
                    model.getPositionAt(literal.end),
                ),
                color: literal.color,
            }));
        },
        provideColorPresentations(model, info) {
            const text = formatColorLiteral(model.getValueInRange(info.range), info.color);
            return text ? [{ label: text, textEdit: { range: info.range, text } }] : [];
        },
    };
    monaco.languages.registerColorProvider('lua', provider);
    monaco.languages.registerColorProvider('json', provider);
    return provider;
}
