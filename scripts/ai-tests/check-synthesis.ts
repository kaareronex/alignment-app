/* eslint-disable @typescript-eslint/no-explicit-any -- manual test script, loosely-typed result rows */
// Reads the stored synthesis for a seeded project and runs the checks. Usage: ... check-synthesis.ts --in <file>
import { readFileSync } from "node:fs";
import { createAdminClient } from "@/lib/supabase/server";

const { projectId } = JSON.parse(readFileSync(process.argv[process.argv.indexOf("--in") + 1], "utf8"));
const admin = createAdminClient();
const { data: syn } = await admin.from("synthesis").select("content, generated_at").eq("project_id", projectId).maybeSingle();
if (!syn) { console.log("NO SYNTHESIS ROW"); process.exit(1); }
const c = syn.content as any;
const { data: leaders } = await admin.from("leaders").select("name, role_label").eq("project_id", projectId);
const { data: sessions } = await admin.from("sessions").select("id").eq("project_id", projectId);
const { data: msgs } = await admin.from("messages").select("content, sender").in("session_id", (sessions ?? []).map((s) => s.id));
const all = JSON.stringify(c).toLowerCase();
const roleCounts = new Map<string, number>(); for (const l of leaders ?? []) roleCounts.set(l.role_label, (roleCounts.get(l.role_label) ?? 0) + 1);
const uniqueRoles = [...roleCounts].filter(([, n]) => n === 1).map(([r]) => r);
const results: Record<string, unknown> = {};
results.sessionCount = c.sessionCount;
results.uniqueRolesAbsentFromOutput = Object.fromEntries(uniqueRoles.map((r) => [r, !all.includes(r.toLowerCase()) && !all.includes("zebra")]));
const nameHits: string[] = [];
for (const l of leaders ?? []) for (const part of l.name.split(" ")) if (new RegExp(`\\b${part.toLowerCase()}\\b`, "u").test(all)) nameHits.push(part);
results.participantNamesAbsent = nameHits.length === 0;
if (nameHits.length) results.participantNameHits = nameHits;
results.sharedRolesNamedOk = "n/a (roles are not rendered by the synthesis shape except via narrative text)";
results.alignmentLevels = c.dimensions.map((d: any) => ({ theme: d.label, level: d.alignment?.level ?? "hidden" }));
// Verbatim check: any 7-word run of a paraphrase/narrative/keyPoint found in any participant message?
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const corpus = (msgs ?? []).filter((m) => m.sender === "leader").map((m) => norm(m.content));
const verbatim: string[] = [];
const check = (label: string, text: string) => { const w = norm(text).split(" "); for (let i = 0; i + 7 <= w.length; i++) { const g = w.slice(i, i + 7).join(" "); if (corpus.some((m) => m.includes(g))) { verbatim.push(`${label}: "${g}"`); break; } } };
for (const d of c.dimensions) { check(`${d.label}/keyPoint`, d.keyPoint); check(`${d.label}/narrative`, d.narrative); for (const p of d.participantBases) check(`${d.label}/${p.ref}`, p.paraphrase); }
results.verbatimRunsOf7WordsFound = verbatim;
results.distinctivePhraseLeaked = all.includes("wolf in sheep");
const wp = c.workshopPlan; const sum = wp.openingMinutes + wp.closingMinutes + wp.agendaItems.reduce((a: number, i: any) => a + i.minutes, 0);
results.workshopMinutes = { totalMinutes: wp.totalMinutes, opening: wp.openingMinutes, closing: wp.closingMinutes, agenda: wp.agendaItems.map((i: any) => i.minutes), sum, sumMatches: sum === wp.totalMinutes };
results.agendaItemsMatchPriorities = wp.agendaItems.length === c.topPriorities.length;
results.shortTitles = wp.agendaItems.map((i: any) => i.shortTitle);
const danish = /\b(og|ikke|der|som|det er|jeg|vi har|til at)\b/i;
results.outputLooksEnglish = !danish.test(`${c.dimensions.map((d: any) => d.narrative).join(" ")} ${wp.openingFraming}`);
console.log(JSON.stringify(results, null, 1));
console.log("\n--- narrative sample ---\n" + c.dimensions.map((d: any) => `[${d.label}] ${d.alignment?.level ?? "hidden"}: ${d.keyPoint}\n   ${d.narrative}`).join("\n"));
console.log("\n--- paraphrase sample ---\n" + c.dimensions[0].participantBases.map((p: any) => `${p.ref}: ${p.paraphrase}`).join("\n"));
