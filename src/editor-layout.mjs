import { clampMinimapWidth } from './editor-preferences.mjs';

export const SIDEBAR_MIN_WIDTH = 150;
export const SIDEBAR_COLLAPSED_WIDTH = 26;
export const DOCK_COLLAPSED_HEIGHT = 32;
export const DOCK_DEFAULT_HEIGHT = 170;
export const RESIZE_KEY_STEP = 20;
export const LAYOUT_ANIMATION_MS = 230;
export const SECTION_ANIMATION_MS = 190;

const SIDEBAR_MAX_WIDTH = 440;
const SIDEBAR_MAX_FRACTION = 0.46;
const DOCK_MIN_HEIGHT = 85;
const EDITOR_MIN_HEIGHT = 180;
const MINIMAP_SCALES = [1, 2, 3];
const MINIMAP_GUTTER = 11;
const MINIMAP_PADDING = 8;
const MIN_ESTIMATED_EDITOR_WIDTH = 200;
const DEFAULT_SIDEBAR_WIDTH = 220;
const EDITOR_HORIZONTAL_INSET = 60;
const ESTIMATED_FONT_WIDTH_RATIO = 0.6;
const GLYPH_ROUNDING_BIAS = 0.125;

export function sidebarMaximum(windowWidth) {
    return Math.min(
        SIDEBAR_MAX_WIDTH,
        Math.max(SIDEBAR_MIN_WIDTH, Math.floor(windowWidth * SIDEBAR_MAX_FRACTION)),
    );
}

export function clampSidebarWidth(width, windowWidth) {
    return Math.max(SIDEBAR_MIN_WIDTH, Math.min(sidebarMaximum(windowWidth), Math.round(width)));
}

export function clampDockHeight(height, availableHeight) {
    return Math.max(DOCK_MIN_HEIGHT, Math.min(availableHeight - EDITOR_MIN_HEIGHT, height));
}

export function calculateMinimapSizing(
    desiredWidth,
    editorWidth,
    viewportWidth,
    pixelRatio,
    fontSize,
) {
    const width = clampMinimapWidth(desiredWidth);
    const ratio = pixelRatio || 1;
    const available = Math.max(
        MIN_ESTIMATED_EDITOR_WIDTH,
        (editorWidth || viewportWidth - DEFAULT_SIDEBAR_WIDTH) - EDITOR_HORIZONTAL_INSET,
    );
    const fontWidth = fontSize * ESTIMATED_FONT_WIDTH_RATIO;
    const charWidth = (scale) =>
        (ratio >= 2
            ? Math.round(scale * 2)
            : Math.max(scale, Math.floor(scale * ratio + GLYPH_ROUNDING_BIAS))) / ratio;
    const scale =
        MINIMAP_SCALES.find((value) => {
            const glyphWidth = charWidth(value);
            return (
                Math.floor(((available - MINIMAP_GUTTER) * glyphWidth) / (fontWidth + glyphWidth)) +
                    MINIMAP_PADDING >=
                width
            );
        }) || MINIMAP_SCALES.at(-1);
    return { scale, maxColumn: Math.max(1, Math.round(width / charWidth(scale))) };
}

export function interpolate(from, to, progress) {
    return from + (to - from) * progress;
}

export function animateFrames(duration, step, finish, scheduler) {
    const start = scheduler.now();
    let handle = null;
    let cancelled = false;

    function frame(now) {
        if (cancelled) return;
        const progress = Math.max(0, Math.min(1, (now - start) / duration));
        step(1 - Math.pow(1 - progress, 3));
        if (cancelled) return;
        if (progress === 1) {
            handle = null;
            finish();
        } else handle = scheduler.queue(frame);
    }

    handle = scheduler.queue(frame);
    return () => {
        cancelled = true;
        if (handle !== null) scheduler.cancel(handle);
        handle = null;
    };
}
