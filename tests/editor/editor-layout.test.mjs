import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    sidebarMaximum,
    clampSidebarWidth,
    clampDockHeight,
    calculateMinimapSizing,
    interpolate,
    animateFrames,
} from '../../src/editor-layout.mjs';

test('sidebar limits respect window size and absolute bounds', () => {
    assert.equal(sidebarMaximum(200), 150);
    assert.equal(sidebarMaximum(800), 368);
    assert.equal(sidebarMaximum(1260), 440);
    assert.equal(clampSidebarWidth(200.4, 900), 200);
    assert.equal(clampSidebarWidth(600, 800), 368);
});

test('dock keeps enough space for the editor', () => {
    assert.equal(clampDockHeight(170, 820), 170);
    assert.equal(clampDockHeight(400, 500), 320);
    assert.equal(clampDockHeight(200, 200), 85);
    assert.equal(clampDockHeight(20, 500), 85);
});

test('minimap sizing uses the expected scale and column count', () => {
    assert.deepEqual(calculateMinimapSizing(100, 900, 1260, 1, 14), { scale: 2, maxColumn: 50 });
    assert.deepEqual(calculateMinimapSizing(100, 900, 1260, 2, 14), { scale: 2, maxColumn: 50 });
    assert.deepEqual(
        calculateMinimapSizing(0, 0, 1260, 1, 14),
        calculateMinimapSizing(100, 0, 1260, 1, 14),
    );
    assert.equal(interpolate(100, 200, 0.25), 125);
});

function fakeScheduler() {
    let sequence = 0;
    const pending = new Map();
    return {
        now: () => 0,
        queue(callback) {
            const id = ++sequence;
            pending.set(id, callback);
            return id;
        },
        cancel(id) {
            pending.delete(id);
        },
        tick(time) {
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) callback(time);
        },
        pending,
    };
}

test('animation delivers eased frames and finishes once', () => {
    const scheduler = fakeScheduler();
    const frames = [];
    let finishes = 0;
    animateFrames(
        100,
        (progress) => frames.push(progress),
        () => finishes++,
        scheduler,
    );
    scheduler.tick(50);
    scheduler.tick(100);
    assert.deepEqual(frames, [0.875, 1]);
    assert.equal(finishes, 1);
    assert.equal(scheduler.pending.size, 0);
});

test('cancelling an animation discards its queued frame', () => {
    const scheduler = fakeScheduler();
    const stop = animateFrames(
        100,
        () => assert.fail('Unexpected frame'),
        () => assert.fail('Unexpected completion'),
        scheduler,
    );
    stop();
    scheduler.tick(100);
    assert.equal(scheduler.pending.size, 0);
});

test('cancelling during a frame does not queue another frame', () => {
    const scheduler = fakeScheduler();
    const stop = animateFrames(
        100,
        () => stop(),
        () => assert.fail('Unexpected completion'),
        scheduler,
    );
    scheduler.tick(50);
    assert.equal(scheduler.pending.size, 0);
});
