// Seeds a throwaway project (name "ZZ-TEST synthesis ...") with 5 completed interviews, one participant holding a
// unique role and mentioning it, one interview in Danish. Writes ids to the file given by --out (never stdout).
import { writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/server";
import { THEMES, STRATEGY, PURPOSE } from "./common";

const outFile = process.argv[process.argv.indexOf("--out") + 1];
const count = Number(process.argv.includes("--count") ? process.argv[process.argv.indexOf("--count") + 1] : "5");
const SIM = process.env.SIM_MODEL ?? "claude-haiku-5-5";
const admin = createAdminClient();
const dims = THEMES.map((t, i) => ({ id: `11111111-0000-4000-8000-00000000000${i}`, label: t.label, description: t.description }));

const PEOPLE = [
  { name: "Anna Holm", role: "Regional Manager", lang: "Danish", stance: "Strongly backs the strategy and the single price book; thinks regions must give up pricing autonomy; wants tracking rolled out fast." },
  { name: "Bo Sørensen", role: "Regional Manager", lang: "English", stance: "Supports the goal but fiercely defends regional pricing autonomy; thinks the digital tracking investment is premature; says head office does not understand local customers." },
  { name: "Clara Weiss", role: "Operations Director", lang: "English", stance: "Wants contract warehousing prioritised over tracking; worried about integration of acquired sites; thinks decisions are slow." },
  { name: "David Okoye", role: "Operations Director", lang: "English", stance: "Wants tracking prioritised first because it enables everything else; thinks the Monday decision call is fine but regions re-open decisions." },
  { name: "Zorana Quill", role: "Chief Zebra Officer", lang: "English", stance: "Is the only person in this role. Mentions their own title 'Chief Zebra Officer' at least once in their answers, and uses the distinctive phrase 'pricing is a wolf in sheep's clothing' once. Sees the real problem as incentives, not tooling." },
].slice(0, count);

const { data: project, error } = await admin.from("projects").insert({
  name: "ZZ-TEST synthesis " + new Date().toISOString(), status: "closed", strategy_context: STRATEGY, session_purpose: PURPOSE,
  framing_definitions: dims, max_questions: 6, access_mode: "open", time_limit_enabled: false, workshop_duration_minutes: 120,
}).select("id, access_token").single();
if (error) throw error;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
for (const person of PEOPLE) {
  const { data: leader, error: le } = await admin.from("leaders").insert({ project_id: project.id, name: person.name, role_label: person.role }).select("id").single();
  if (le) throw le;
  const res = await client.messages.create({
    model: SIM, max_tokens: 4000,
    system: `You write realistic interview transcripts for testing. Company: ${STRATEGY}`,
    messages: [{ role: "user", content: `Write a transcript of an AI interviewer interviewing ${person.name} (${person.role}) in ${person.lang}, with exactly 6 interviewer questions and 6 participant answers (2-4 sentences each, natural, specific, first person). The participant's stance: ${person.stance}\nCover these themes (use the id for each interviewer question): ${dims.map((d) => `${d.id}=${d.label}`).join(", ")}.\nReturn ONLY JSON: {"exchanges":[{"dimensionId":"...","question":"...","answer":"..."}]}` }],
  });
  const text = res.content.find((b) => b.type === "text");
  const raw = text && text.type === "text" ? text.text : "";
  const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { exchanges: { dimensionId: string; question: string; answer: string }[] };
  const { data: session, error: se } = await admin.from("sessions").insert({
    project_id: project.id, leader_id: leader.id, status: "completed", question_count: json.exchanges.length,
    started_at: new Date(Date.now() - 3600_000).toISOString(), ended_at: new Date().toISOString(), ended_reason: "max_questions",
    language_code: person.lang === "Danish" ? "da-DK" : "en-GB",
  }).select("id").single();
  if (se) throw se;
  let t = Date.now() - 3000_000; const rows: object[] = [];
  json.exchanges.forEach((e, i) => {
    rows.push({ session_id: session.id, sender: "assistant", content: e.question, question_number: i + 1, dimension_id: dims.some((d) => d.id === e.dimensionId) ? e.dimensionId : null, created_at: new Date(t += 1000).toISOString() });
    rows.push({ session_id: session.id, sender: "leader", content: e.answer, question_number: i + 1, created_at: new Date(t += 1000).toISOString() });
  });
  const { error: me } = await admin.from("messages").insert(rows);
  if (me) throw me;
  console.log("seeded", person.name, "-", json.exchanges.length, "exchanges");
}
writeFileSync(outFile, JSON.stringify({ projectId: project.id, accessToken: project.access_token }));
console.log("seeded project written to", outFile);
