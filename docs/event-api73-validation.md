# API 73 event validation

Historical API 73 fixture results. Raw output files are not included in this source release. See also the [API 74 report](event-api74-gc-validation.md).

Entity appearance/disappearance events were added before these lifecycle and performance runs. The original local reports recorded source hashes, platform, executable hash and raw samples.

## Scope

These checks execute the shipped Lua event module in isolated host fixtures that copy snapshots. JIT is disabled to match `initialize_runtime` in `native/payload/payload.c`. Fixtures model one timer/bridge per script, errors, Stop and runtime retirement. They do **not** execute JNI queries, Minecraft scheduling, native cancellation, Lua-state destruction, memory-guard enforcement or DLL replacement. Live/native lifecycle verification remains outstanding.

## Lifecycle stress

Run `npm run events:lifecycle:test`.

Three fresh processes passed, totaling:

- 12,000 run lifecycles: 6,000 sequential and 6,000 across groups of eight simultaneously active fixture runs.
- 2,400 deliberately injected callback/query failures.
- 14,400 modeled bridge opens and exactly 14,400 closes in the repeated scenarios.
- Stop/retirement, unsubscribe/re-subscribe, once-only idle shutdown, player/world resets and independent ownership checks.
- Callback-capture and retired-environment weak-reference collection checks.
- Additional timer/bridge allocation rollback, foreign-handle rejection, 32-subscription limits and 128-position watch quota/reuse checks.

After warmup, retired Lua heap remained at 64.024 KiB in each process, below the explicit 256 KiB variation allowance. These figures describe Lua fixture collection, not native/JVM memory ownership.

Raw results: `events-lifecycle-api73.json`.

## Performance

Run `npm run events:bench`.

Three fresh-process samples per scenario; paired API 72 control/API 73 candidate order alternates. The saved API 72 source control (`events-api72-control.lua`) has SHA-256 `384f78d71a154af02d3658ecd3db2803f1186ac29e9b93174e812a4cb26028f3`. Timings include fixture mutation, copied snapshot generation, the sampler and no-op callbacks, using `os.clock`. Batch timing reduces timer quantization; p95 values are batch-normalized values, not per-tick latency percentiles. All fixtures use short strings; dense cases maximize record counts, not text lengths.

| Workload | API 72 mean ms/cycle | API 73 mean ms/cycle | API 73 p95 batch ms/cycle |
| --- | ---: | ---: | ---: |
| Legacy health listener | 0.0015 | 0.0014 | Below timer resolution |
| Mixed existing events | 0.188 | 0.196 | 0.200 |
| Dense existing snapshots, stable | 5.083 | 5.250 | 6.000 |
| Dense existing snapshots, changing | 11.667 | 12.000 | 14.000 |
| Nearby entities, 128 mobs + 128 players, stable | ? | 0.344 | 0.400 |
| Nearby entities, complete turnover | ? | 1.192 | 1.600 |
| Mixed events including nearby entities | ? | 0.240 | 0.300 |
| Dense events including nearby entities, stable | ? | 5.542 | 7.000 |
| Dense events including nearby entities, changing | ? | 14.083 | 16.000 |
| Eight simultaneous mixed-event fixture runs | ? | 1.964 | 2.200 |

The eight-script fixture shares one Lua process and collector; real native runs have separate Lua states. Every cycle samples each active script once; the eight-script row is the aggregate cycle, not the per-script cost. These timings cannot establish real game frame cost or native query latency.

All 14 predefined fixture timing checks passed: existing workloads allow 25% plus 0.05 ms regression; non-dense workloads allow 10 ms per cycle and dense workloads 100 ms per cycle. The dense allowance is not a recommendation to consume an entire 100 ms sampling interval; JNI/game scheduling still need headroom.

### Memory finding

Nearby-only fixtures retained about 599 KiB after collection and observed 2.1â€“2.7 MiB at batch boundaries. Eight mixed fixture runs retained about 1.3 MiB together. Dense fixtures observed roughly 13â€“23 MiB, with about 4.6â€“4.9 MiB retained after collection. These numbers include the fixture's source data as well as script snapshots, and are not true peaks or measurements under the native per-script guard. In particular, the default 8 MiB budget is **not certified** for dense scoreboard/roster subscriptions. Large payloads and multiple listeners can create substantial allocation pressure; subscribe only to the needed event groups and verify the intended workload under its real memory budget.

Raw samples and timing gates: `events-performance-api73.json`.

## Remaining release validation

Run these scenarios in disposable/native game hosts and live supported clients to verify JNI references, scheduler cancellation, Stop/error/reload cleanup, actual memory-guard behavior and frame-time effects. The isolated fixtures are regression coverage, not a substitute for those checks. Portable packaging has not been rebuilt by this work.
