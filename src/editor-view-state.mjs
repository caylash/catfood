export const FOLDING_CONTRIBUTION = 'editor.contrib.folding';
const MAX_COLLAPSED_REGIONS = 5000;

export function snapshotEditorView(saved) {
    if (!saved) return null;
    return {
        viewState: saved.viewState,
        contributionsState: {
            [FOLDING_CONTRIBUTION]: saved.contributionsState?.[FOLDING_CONTRIBUTION],
        },
    };
}

export function restoreEditorViewport(saved) {
    const view = saved?.viewState;
    const position = view?.firstPosition;
    if (
        !Number.isInteger(position?.lineNumber) ||
        position.lineNumber < 1 ||
        !Number.isInteger(position?.column) ||
        position.column < 1 ||
        !Number.isFinite(view.scrollLeft) ||
        !Number.isFinite(view.firstPositionDeltaTop)
    )
        return null;
    const folding = saved.contributionsState?.[FOLDING_CONTRIBUTION];
    const contributionsState =
        folding &&
        Array.isArray(folding.collapsedRegions) &&
        folding.collapsedRegions.length <= MAX_COLLAPSED_REGIONS
            ? { [FOLDING_CONTRIBUTION]: folding }
            : {};
    return { cursorState: [], viewState: view, contributionsState };
}

export function pruneEditorViews(views, scripts) {
    const documentIds = new Set(scripts.map((item) => item.id));
    return Object.fromEntries(
        Object.entries(views || {}).filter(
            ([id, view]) => documentIds.has(id) && view?.viewState?.firstPosition,
        ),
    );
}
