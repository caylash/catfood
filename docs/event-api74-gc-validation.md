# API 74 features and GC validation

Historical fixture results. Raw output files are not included in this source release.

## Changes

- `events.names()` returns supported named events in a fresh sorted array.
- `events.stats()` returns this run's event/position counts and a detached per-event count map.
- `events.clear()` releases all current event and block-watch subscriptions, including during callback delivery. It leaves unrelated catfood callbacks/tasks alone.
- `velocityChange`, `airChange`, `absorptionChange`, `maxHealthChange` and `sleepingChange` reuse the existing player snapshot query.
- Unsubscribing releases unused baseline families immediately; retained disconnected handles no longer keep copied block positions alive.
- Sidebar-only listeners retain only the sidebar; held/cursor-only listeners drop unused inventory/armor sections. Player listeners retain only needed fields, plus position for environment sampling.
- Unsubscribed event topics no longer create queued messages, and the redundant audience sort was removed.

Payload copies remain independent. Values deliberately held by a script remain its responsibility. No forced full GC, collector parameter changes, native allocator changes or relaxed memory guard were added.

## GC regression checks

`npm run helpers:test` includes `events-management-gc.test.lua`. It verifies discovery/counter copy isolation, five new state payloads, bulk cleanup/re-registration during delivery, and weak-reference collection of:

- Unused objectives/teams with a sidebar-only listener.
- Unused inventory/armor with a held-item-only listener.
- Unrelated held-item metadata with a movement listener.
- A family's final baseline while another family's timer stays active.
- Copied watch coordinates after unsubscribe, even while its disconnected handle is retained.
- The final retired module environment.

Machine-readable result: `events-gc-api74.json`.

## Lifecycle stress

`npm run events:lifecycle:test` passed 12,000 modeled run lifecycles across three fresh processes, including 2,400 expected query/callback failures. Groups of eight simultaneously active fixtures verify isolation. Repeated cases now include the five new player events, subscription stats and bulk clear. Allocation rollback, once-only shutdown, quota reuse, foreign handles and weak-reference collection are also checked.

Retired Lua heap was flat at 65.579 KiB within the first process; all samples passed the explicit 256 KiB variation allowance. Modeled bridge opens/closes balanced in every process.

Raw report: `events-lifecycle-api74.json`.

## Paired performance and allocation measurements

`npm run events:bench` compares the preserved API 73 source (`events-api73-control.lua`) with the current sampler. Each variant/scenario runs in three fresh processes, with alternating paired order. The source, fixture, executable and benchmark hashes are recorded. JIT is disabled to match the delivered native runtime policy.

The sidebar-only case dropped from **1.875 to 0.917 ms/cycle (51.1% less fixture time)** and retained **795.6 KiB (0.78 MiB) less**. The benchmark still constructs full copied query results; it does not claim a corresponding drop in total allocation volume. Fully subscribed dense workloads remain expensive.

| Fixture scenario | API 73 ms/cycle | API 74 ms/cycle | API 73 / 74 retained KiB | API 73 / 74 allocated KiB/cycle |
| --- | ---: | ---: | ---: | ---: |
| legacy | 0.0014 | 0.0027 | 158.4 / 163.2 | 1.0 / 0.9 |
| mixed_base | 0.1680 | 0.1760 | 200.2 / 205.0 | 123.5 / 123.5 |
| dense_base | 5.0417 | 5.1250 | 4915.4 / 4920.2 | 2205.1 / 2205.1 |
| dense_churn_base | 12.0833 | 12.0000 | 4915.4 / 4920.2 | 7810.5 / 7810.5 |
| entities_steady | 0.3500 | 0.3520 | 602.6 / 607.3 | 268.1 / 268.1 |
| entities_churn | 1.1667 | 1.1917 | 602.2 / 606.9 | 927.8 / 923.6 |
| mixed_entities | 0.2320 | 0.2320 | 236.1 / 241.3 | 157.7 / 157.7 |
| dense_entities | 5.5417 | 5.5417 | 5191.8 / 5197.6 | 2472.2 / 2472.1 |
| dense_entities_churn | 13.8333 | 14.1667 | 5192.4 / 5197.6 | 8734.5 / 8734.5 |
| eight_scripts | 1.8320 | 1.8360 | 1326.0 / 1364.8 | 1261.9 / 1261.7 |
| dense_sidebar | 1.8750 | 0.9167 | 3719.3 / 2923.7 | 804.6 / 804.8 |
| dense_held | 0.0255 | 0.0155 | 2926.3 / 2921.4 | 11.4 / 11.4 |

All 48 predefined checks passed: mean-time regression allows 25% + 0.05 ms; allocation volume and retained heap allow 15% + 4 KiB; absolute fixture time allows 10 ms/cycle for non-dense cases and 100 ms/cycle for dense cases. Small legacy-listener timing rose from 0.0014 to 0.0027 ms/cycle due to additional bookkeeping. These limits are fixture regression gates, not game-frame guarantees.

Allocation volume is measured separately with automatic collection temporarily stopped **only in the benchmark**. Two dense probe cycles or ten other probe cycles measure heap growth; normal collection is restored afterward. Retained heap is measured after collection before that probe. Timed workload measurements use normal GC. Fixture source data is included in all Lua heap totals. Observed batch-boundary heap is not a true peak, and GC phase can change those observations substantially.

Raw samples and checks: `events-performance-api74.json`.

## Limits and remaining validation

All measurements execute the shipped Lua module in copying host fixtures, including fixture mutation and no-op callbacks. Stop/error/reload ownership is modeled. These checks do not execute JNI, native Lua-state destruction, JVM scheduling, native memory-guard enforcement, real DLL replacement or Minecraft frame-time measurement. Eight-script fixtures share one process/collector, unlike separate native Lua states.

The fully subscribed dense changing fixture still allocates roughly 8.5 MiB/cycle in this model. Narrower retention does not eliminate the native full-snapshot construction cost, and the default 8 MiB script budget is not certified for dense subscriptions. Native/live memory and lifecycle verification remain necessary. Portable packaging was not rebuilt.
