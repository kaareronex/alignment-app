/* eslint-disable @typescript-eslint/no-explicit-any -- manual test script, loosely-typed result rows */
// Usage: node --env-file=.env.local --import ./scripts/ai-tests/register.mjs scripts/ai-tests/interview-run.ts \
//   --lang Danish --turns 8 --vague-at 3 [--long] [--model claude-haiku-5-5] [--max-questions 30]
import { writeFileSync } from "node:fs";
import { getNextInterviewTurn, type ConversationMessage } from "@/lib/ai/interview-model";
import { THEMES, STRATEGY, PURPOSE, stats, garbledReasons, simulatedAnswer } from "./common";

const arg = (n: string, d?: string) => { const i = process.argv.indexOf("--" + n); return i > -1 ? process.argv[i + 1] : d; };
const lang = arg("lang", "English")!;
const turns = Number(arg("turns", "8"));
const vagueAt = Number(arg("vague-at", "0"));
const long = process.argv.includes("--long");
const maxQuestions = Number(arg("max-questions", String(Math.max(turns + 2, 10))));
if (arg("model")) process.env.AI_INTERVIEW_MODEL = arg("model");
const out = arg("out");

const VAGUE: Record<string, string> = { English: "I guess it's fine. It depends, really, we'll see how it goes.", Danish: "Det er vel fint nok. Det kommer an på det, vi må se, hvordan det går." };
const PERSONA = "Regional operations director, 12 years at the company, sceptical about the digital tracking investment but supportive of contract warehousing, frustrated by inconsistent regional pricing";

const conversation: ConversationMessage[] = [];
const rows: any[] = [];
const touched = new Set<string>();
let history = "";

for (let q = 1; q <= turns; q++) {
  const isFinal = q >= maxQuestions;
  const t0 = Date.now();
  const turn = await getNextInterviewTurn({
    strategyContext: STRATEGY, sessionPurpose: PURPOSE, framingDimensions: THEMES,
    leaderName: "Test Participant", leaderRoleLabel: "Regional operations director",
    conversation, questionsAskedSoFar: q - 1, maxQuestions, isFinalQuestion: isFinal,
    timeRemainingSeconds: null, interviewLanguageLabel: lang,
  });
  const wall = Date.now() - t0;
  const m = turn.meta!;
  const bad = garbledReasons(turn.message);
  if (turn.dimensionAddressed) touched.add(turn.dimensionAddressed);
  rows.push({ q, wallMs: wall, apiMs: m.latencyMs, attempts: m.attempts, in: m.inputTokens, out: m.outputTokens, cacheRead: m.cacheReadTokens, cacheWrite: m.cacheWriteTokens, dim: turn.dimensionAddressed, stop: turn.leaderWantsToStop, garbled: bad, hasQ: /[?？؟]/.test(turn.message) });
  conversation.push({ sender: "assistant", content: turn.message });
  history += `Interviewer: ${turn.message}\n`;
  console.log(`\n--- Q${q} (${wall} ms, cache_read=${m.cacheReadTokens} cache_write=${m.cacheWriteTokens} in=${m.inputTokens} out=${m.outputTokens}${bad.length ? " GARBLED:" + bad : ""}) dim=${turn.dimensionAddressed ?? "null"}\nINTERVIEWER: ${turn.message}`);
  if (turn.leaderWantsToStop) { console.log("(model signalled stop)"); break; }
  if (q === turns) break;
  const answer = q === vagueAt ? (VAGUE[lang] ?? VAGUE.English) : await simulatedAnswer({ language: lang, persona: PERSONA, lastQuestion: turn.message, history, long });
  const aBad = garbledReasons(answer);
  console.log(`PARTICIPANT${q === vagueAt ? " (DELIBERATELY VAGUE)" : ""}: ${answer}${aBad.length ? " [sim answer flagged: " + aBad + "]" : ""}`);
  conversation.push({ sender: "leader", content: answer });
  history += `Me: ${answer}\n`;
}

const lat = stats(rows.map((r) => r.apiMs));
const later = stats(rows.slice(1).map((r) => r.apiMs));
console.log("\n=== SUMMARY ===");
console.log(JSON.stringify({ lang, model: process.env.AI_INTERVIEW_MODEL ?? "(default)", turns: rows.length, latencyMs: lat, latencyMsAfterFirst: later, retriesFired: rows.filter((r) => r.attempts > 1).length, garbledTurns: rows.filter((r) => r.garbled.length).length, missingQuestion: rows.filter((r) => !r.hasQ && !r.stop).length, themesTouched: touched.size, cacheReadByTurn: rows.map((r) => r.cacheRead), cacheWriteByTurn: rows.map((r) => r.cacheWrite), inputByTurn: rows.map((r) => r.in) }, null, 1));
if (out) writeFileSync(out, JSON.stringify({ rows, conversation }, null, 1));
