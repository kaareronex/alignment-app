# AI provider migration: test report (Anthropic, December 2026)

Raw transcripts and per-turn numbers are in `docs/ai-migration-test-runs/`.
Scripts: `scripts/ai-tests/`. All tests ran against the new Supabase project
using throwaway projects named `ZZ-TEST ...` (still present; delete when ready).

## Per-turn latency (ms, interview, 8 turns each, same persona, sequential runs)

| Model | Language | mean | p50 | p95/max | Push-back on vague answer |
|---|---|---|---|---|---|
| claude-sonnet-5-5 | English | 3955 (3540 excl. first) | 4377 | 6862 | Yes, direct ask for a concrete example |
| claude-sonnet-5-5 | Danish | 4565 | 4947 | 8073 | Yes, concrete example requested |
| claude-haiku-5-5 | English | 1774 | 1694 | 2395 | Weak: rephrased the question |
| claude-haiku-5-5 | Danish | 2211 | 2282 | 2569 | No: moved to another theme |

First turn includes the cache write. Decision: default stays Sonnet; Haiku is
about 2x faster but its push-back is not reliable.

## Prompt caching
Stable prefix about 3010 tokens (3018 in Danish). Turn 1: cache_write=3010,
cache_read=0. Turns 2-8: cache_read=3010, cache_write=0 in every run. Pacing
block and conversation are uncached (`in=` grows 93 -> 1864 over 8 turns).

## Long conversation
14 turns (the model closed after covering all four themes, so 25 was not
reached), input grew to 6083 tokens, 0 garbled turns, 0 retries. Two turns
without a `?` were valid closing remarks (`isClosingRemark`).

## Concurrency: 15 simultaneous sessions x 4 turns, Sonnet
60/60 succeeded, 0 failed, 0 retries, wall time 16 s. Latency mean 3221,
p50 3118, p95 5322, max 6445. Cache read on 45/60 turns (the 15 simultaneous
first turns all precede any cache write, as expected). Rate-limit headers:
requests 1000/min (lowest remaining seen 994), input tokens 500k/min (lowest
456k), output tokens 80k/min (lowest 78k), total 580k/min (lowest 536k).

## Lobby / Realtime with the new keys
- Two anon-key subscribers on `project-timer:<id>` both received the
  server-side broadcast 237 ms after sending.
- Real UI: a participant tab waiting in lobby switched to the first question
  after "Start timer" was pressed on `/project/<token>/status`.
- Name picker (anon RPC) and session creation (service-role) work.

## Real-UI interview (open mode, Danish)
First question in Danish, vague answer drew a push-back asking for a concrete
example; cache_read=2831 on turn 2; turn latency 2931 and 2679 ms.

## Synthesis (5 seeded participants, one unique role, one Danish interview)
Opus 5.5: 58.8 s, 9843 in / 6014 out tokens. Generated through the real
`generateSynthesis` action. Alignment levels shown (5 >= 3). Workshop minutes
120 = 10 + 14 + 28+17+17+17+17. Unique role ("Chief Zebra Officer"), all
participant names and the distinctive phrase absent from the output. Output
English. **Caveat:** a 7-word-run check found 5 short runs shared with
participant answers (key point, narrative, one paraphrase); no distinctive
phrase leaked, but paraphrasing is not fully verbatim-free. The prompt is
unchanged from the previous provider.

## Not re-tested
Fewer than 3 participants hiding the alignment indicator: that logic lives in
`app/admin/actions.ts` and was not changed.
