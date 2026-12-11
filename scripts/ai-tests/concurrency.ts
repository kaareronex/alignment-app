// Usage: ... concurrency.ts --sessions 15 --turns 4 [--model X]
import { getNextInterviewTurn, type ConversationMessage } from "@/lib/ai/interview-model";
import { THEMES, STRATEGY, PURPOSE, stats } from "./common";

const arg = (n: string, d?: string) => { const i = process.argv.indexOf("--" + n); return i > -1 ? process.argv[i + 1] : d; };
const N = Number(arg("sessions", "15"));
const TURNS = Number(arg("turns", "4"));
if (arg("model")) process.env.AI_INTERVIEW_MODEL = arg("model");
const ANSWERS = [
  "Honestly I think the direction is clear on paper, but the regions interpret it differently, especially around pricing.",
  "The first thing we should stop is the parallel IT projects. We have three tracking pilots and none of them talk to each other.",
  "Decisions get made in the Monday call, but then the regional managers re-open them on Tuesday with their own numbers.",
  "A year from now I would want to see one price book and one tracking platform, and fewer escalations to head office.",
  "I would add that the acquired sites feel like second-class citizens, which slows everything down.",
];

type Row = { s: number; q: number; ms: number; attempts: number; cacheRead: number; cacheWrite: number; err?: string; rl?: Record<string, string> };
const rows: Row[] = [];
const t0 = Date.now();

async function runSession(s: number) {
  const conversation: ConversationMessage[] = [];
  for (let q = 1; q <= TURNS; q++) {
    const start = Date.now();
    try {
      const turn = await getNextInterviewTurn({
        strategyContext: STRATEGY, sessionPurpose: PURPOSE, framingDimensions: THEMES,
        leaderName: `Load Tester ${s}`, leaderRoleLabel: "Regional manager",
        conversation, questionsAskedSoFar: q - 1, maxQuestions: 20, isFinalQuestion: false,
        timeRemainingSeconds: null, interviewLanguageLabel: "English",
      });
      const m = turn.meta!;
      rows.push({ s, q, ms: Date.now() - start, attempts: m.attempts, cacheRead: m.cacheReadTokens, cacheWrite: m.cacheWriteTokens, rl: m.rateLimit });
      conversation.push({ sender: "assistant", content: turn.message }, { sender: "leader", content: ANSWERS[(q - 1 + s) % ANSWERS.length] });
    } catch (e) {
      rows.push({ s, q, ms: Date.now() - start, attempts: 0, cacheRead: 0, cacheWrite: 0, err: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
      return;
    }
  }
}

await Promise.all(Array.from({ length: N }, (_, i) => runSession(i + 1)));
const ok = rows.filter((r) => !r.err);
console.log(JSON.stringify({
  sessions: N, turnsPerSession: TURNS, model: process.env.AI_INTERVIEW_MODEL ?? "(default)", wallSeconds: Math.round((Date.now() - t0) / 1000),
  succeeded: ok.length, failed: rows.length - ok.length, errors: [...new Set(rows.filter((r) => r.err).map((r) => r.err))],
  latencyMs: stats(ok.map((r) => r.ms)), retriesFired: ok.filter((r) => r.attempts > 1).length,
  cacheReadTurns: ok.filter((r) => r.cacheRead > 0).length + "/" + ok.length,
}, null, 1));
// Rate-limit headers: show the most constrained snapshot seen (lowest tokens/requests remaining) and the limits.
const withRl = ok.filter((r) => r.rl && Object.keys(r.rl).length);
const low = (k: string) => withRl.map((r) => Number(r.rl![k])).filter((n) => !Number.isNaN(n));
for (const k of ["anthropic-ratelimit-requests-limit", "anthropic-ratelimit-requests-remaining", "anthropic-ratelimit-input-tokens-limit", "anthropic-ratelimit-input-tokens-remaining", "anthropic-ratelimit-output-tokens-limit", "anthropic-ratelimit-output-tokens-remaining", "anthropic-ratelimit-tokens-limit", "anthropic-ratelimit-tokens-remaining"]) {
  const v = low(k); if (v.length) console.log(`${k}: min seen ${Math.min(...v)}, max seen ${Math.max(...v)}`);
}
console.log("sample headers:", JSON.stringify(withRl[withRl.length - 1]?.rl ?? {}));
