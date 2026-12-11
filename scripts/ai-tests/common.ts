import Anthropic from "@anthropic-ai/sdk";
import type { FramingDimension } from "@/lib/ai/interview-model";

export const THEMES: FramingDimension[] = [
  { id: "t-direction", label: "Direction", description: "Where the organisation is heading over the next three years and why, in the participant's own words." },
  { id: "t-priorities", label: "Priorities", description: "What should be done first, what should be stopped, and what trade-offs leadership is avoiding." },
  { id: "t-ways", label: "Ways of working", description: "How decisions are made and how teams collaborate across functions today, and what gets in the way." },
  { id: "t-success", label: "Success", description: "Concrete signs, a year from now, that the strategy is working." },
];

export const STRATEGY =
  "Nordvind Logistics is a 900-person freight and warehousing company that has grown through three acquisitions in five years. Leadership has agreed a three-year strategy to move from a regional trucking business to an integrated supply-chain partner for mid-sized retailers, with digital tracking and contract warehousing as the growth engines. Integration of the acquired businesses is uneven, and several regional managers still run their own pricing.";
export const PURPOSE =
  "Surface where the leadership team is and is not aligned on the new strategy before a two-hour alignment workshop.";

export function p(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

export function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const q = (f: number) => s[Math.min(s.length - 1, Math.floor(f * s.length))];
  const sum = xs.reduce((a, b) => a + b, 0);
  return { n: xs.length, min: s[0], p50: q(0.5), p95: q(0.95), max: s[s.length - 1], mean: Math.round(sum / xs.length) };
}

/** Flags control chars, replacement chars, leaked JSON/field names, repeated-token loops. */
export function garbledReasons(text: string): string[] {
  const out: string[] = [];
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) out.push("control-char");
  if (text.includes("�")) out.push("replacement-char");
  if (/"nextQuestion"|"leadIn"|isClosingRemark|dimensionAddressed|leaderWantsToStop/.test(text)) out.push("leaked-field-name");
  if (/^\s*[{\[]/.test(text)) out.push("starts-with-json");
  if (/(\b\w+\b)(\s+\1){4,}/i.test(text)) out.push("repeated-word-loop");
  if (/\\u[0-9a-f]{4}|\\n/.test(text)) out.push("escaped-sequence");
  if (!text.trim()) out.push("empty");
  return out;
}

/** Simulated participant, played by a cheap model so long conversations stay realistic. */
export async function simulatedAnswer(opts: {
  language: string; persona: string; lastQuestion: string; history: string; long: boolean; model?: string;
}): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const res = await client.messages.create({
    model: opts.model ?? "claude-haiku-5-5",
    max_tokens: 700,
    system: `You are role-playing a participant being interviewed about their company's strategy. Persona: ${opts.persona}. Company context: ${STRATEGY} Answer in ${opts.language}. Stay in character, speak naturally in first person, no markdown. ${opts.long ? "Give a rich answer of 120-180 words with a concrete example." : "Answer in 2-4 sentences."}`,
    messages: [{ role: "user", content: `Conversation so far:\n${opts.history || "(none)"}\n\nThe interviewer now asks: ${opts.lastQuestion}\n\nYour answer:` }],
  });
  const block = res.content.find((b) => b.type === "text");
  return block && block.type === "text" ? block.text.trim() : "";
}
