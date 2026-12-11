export const memoryGuardChoices = [4, 8, 16, 32, 64];
export const memoryGuard = (value) => (memoryGuardChoices.includes(value) ? value : 8);
const bytes = (value) =>
    value >= 1048576 ? (value / 1048576).toFixed(2) + ' MiB' : (value / 1024).toFixed(1) + ' KiB';
const time = (value) => value.toFixed(value < 10 ? 2 : 1) + ' ms';
const escape = (value) =>
    String(value).replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
export function profilingPanel(
    records,
    selectedId,
    { attached = false, apiVersion = 0, canNavigate = false } = {},
) {
    const heading =
        '<div class="profile-heading"><h4 id="script-profile-title">Script profiling</h4><span>Lua memory · callback timing</span></div>';
    if (!records.length)
        return (
            '<section class="script-profiler" aria-labelledby="script-profile-title">' +
            heading +
            '<p class="profile-note">' +
            (attached && apiVersion < 63
                ? 'Reload the game runtime for profiling (API 63).'
                : 'Run a script in Minecraft to see its memory use and callback timings.') +
            '</p></section>'
        );
    const rows = records
        .map((record) => {
            const p = record.profile,
                selected = record.documentId === selectedId;
            return `<tr${selected ? ' class="profile-selected"' : ''}><th scope="row"><button data-profile-document="${escape(record.documentId)}"${selected ? ' aria-current="true"' : ''}>${escape(record.name)}</button></th><td>${escape(record.state)}</td>${p ? `<td>${bytes(p.memoryBytes)} / ${bytes(p.memoryLimitBytes)}</td><td>${bytes(p.peakMemoryBytes)}</td><td>${time(p.totalMs)}</td><td>${time(p.maxMs)}</td>` : '<td colspan="4">' + escape(record.profileError || 'Waiting for profiling data') + '</td>'}</tr>`;
        })
        .join('');
    const selected = records.find((record) => record.documentId === selectedId),
        p = selected?.profile;
    let detail = '';
    if (p) {
        const sites = p.callbacks
            .filter((site) => site.calls)
            .sort((a, b) => b.maxMs - a.maxMs || b.totalMs - a.totalMs)
            .slice(0, 8);
        detail = `<div class="profile-detail"><div class="profile-heading"><strong>${escape(selected.name)}</strong><span>${p.calls} samples · ${p.tasks} ${p.tasks === 1 ? 'task' : 'tasks'} · ${p.listeners} ${p.listeners === 1 ? 'listener' : 'listeners'}</span></div>${!canNavigate ? '<p class="profile-note">Locations refer to the executed version. Open its unchanged source to jump to a callback.</p>' : ''}${p.allocationDenials ? `<p class="profile-note profile-guard-hit">Memory guard rejected ${p.allocationDenials} allocation${p.allocationDenials === 1 ? '' : 's'}.</p>` : ''}<table class="profile-callbacks" aria-label="Slowest callbacks by maximum duration"><thead><tr><th>Location</th><th>Kind</th><th>Samples</th><th>Average</th><th>Maximum</th><th>Errors</th></tr></thead><tbody>${sites
            .map((site) => {
                const label = escape(
                    (site.source === 'Catfood' ? selected.name : site.source) +
                        (site.line ? ':' + site.line : ''),
                );
                return `<tr><td>${canNavigate && site.source === 'Catfood' ? `<button data-profile-line="${Math.max(1, site.line)}">${label}</button>` : label}</td><td>${escape(site.kind.replaceAll('_', ' '))}</td><td>${site.calls}</td><td>${time(site.totalMs / site.calls)}</td><td>${time(site.maxMs)}</td><td>${site.errors}</td></tr>`;
            })
            .join(
                '',
            )}</tbody></table><p class="profile-note">Timings cover callback invocations and task resumes. task.wait delays are excluded; game API waits are included.</p></div>`;
    }
    return `<section class="script-profiler" aria-labelledby="script-profile-title">${heading}<div class="profile-table-scroll"><table class="profile-scripts" aria-label="Per-script performance"><thead><tr><th>Script</th><th>State</th><th>Lua memory / guard</th><th>Peak</th><th>Active time</th><th>Slowest slice</th></tr></thead><tbody>${rows}</tbody></table>${detail}</div></section>`;
}
