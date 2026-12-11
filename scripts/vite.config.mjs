import { defineConfig } from 'vite';
// Monaco 0.58 can clear or replace the occurrence query while awaiting a model reference.
const occurrenceRaceFix = {
    name: 'catfood-monaco-occurrence-race',
    enforce: 'pre',
    transform(code, id) {
        if (
            !id
                .replaceAll('\\', '/')
                .endsWith(
                    '/monaco-editor/esm/vs/editor/contrib/wordHighlighter/browser/wordHighlighter.js',
                )
        )
            return;
        const before =
            'const queryModelRef = await this.textModelService.createModelReference(WordHighlighter_1.query.modelInfo.modelURI);';
        const after =
            'const queryModelInfo = WordHighlighter_1.query.modelInfo;\n            const queryModelRef = await this.textModelService.createModelReference(queryModelInfo.modelURI);';
        const request =
            'this.workerRequest = this.computeWithModel(queryModelRef.object.textEditorModel, WordHighlighter_1.query.modelInfo.selection,';
        const guarded =
            'if (myRequestId !== this.workerRequestTokenId || WordHighlighter_1.query?.modelInfo !== queryModelInfo) return;\n                this.workerRequest = this.computeWithModel(queryModelRef.object.textEditorModel, queryModelInfo.selection,';
        if (!code.includes(before) || !code.includes(request)) return;
        return { code: code.replaceAll(before, after).replaceAll(request, guarded), map: null };
    },
};

export default defineConfig({
    base: './',
    build: { target: 'es2022', rolldownOptions: { input: 'scripts/index.html' } },
    plugins: [occurrenceRaceFix],
});
