import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    FOLDING_CONTRIBUTION,
    snapshotEditorView,
    restoreEditorViewport,
    pruneEditorViews,
} from '../../src/editor-view-state.mjs';

const viewState = {
    firstPosition: { lineNumber: 4, column: 1 },
    scrollLeft: 0,
    firstPositionDeltaTop: 12,
};
const folding = { collapsedRegions: [{ startLineNumber: 1, endLineNumber: 3, isCollapsed: true }] };

test('view snapshots retain scrolling and folding but not cursor state', () => {
    const saved = snapshotEditorView({
        viewState,
        cursorState: [{ position: { lineNumber: 20 } }],
        contributionsState: { [FOLDING_CONTRIBUTION]: folding, extra: {} },
    });
    assert.deepEqual(saved, { viewState, contributionsState: { [FOLDING_CONTRIBUTION]: folding } });
    assert.deepEqual(restoreEditorViewport(saved), { cursorState: [], ...saved });
    assert.equal(snapshotEditorView(null), null);
});

test('invalid viewport coordinates are rejected and excessive fold data is ignored', () => {
    assert.equal(
        restoreEditorViewport({ viewState: { ...viewState, firstPosition: { lineNumber: 0 } } }),
        null,
    );
    assert.equal(
        restoreEditorViewport({ viewState: { ...viewState, scrollLeft: Infinity } }),
        null,
    );
    assert.deepEqual(
        restoreEditorViewport({
            viewState,
            contributionsState: {
                [FOLDING_CONTRIBUTION]: { collapsedRegions: Array(5001).fill({}) },
            },
        }).contributionsState,
        {},
    );
});

test('only existing documents retain stored view state', () => {
    assert.deepEqual(
        pruneEditorViews({ kept: { viewState }, removed: { viewState }, invalid: {} }, [
            { id: 'kept' },
            { id: 'invalid' },
        ]),
        { kept: { viewState } },
    );
});
