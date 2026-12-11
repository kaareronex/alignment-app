// Creates a throwaway lobby-mode project (name starts "ZZ-TEST"), subscribes TWO anon-key clients to the
// timer channel exactly like session-view.tsx does, then fires the real server-side broadcast.
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { broadcastProjectTimerStarted } from "@/lib/realtime-broadcast";
import { THEMES } from "./common";

const admin = createAdminClient();
const { data: project, error } = await admin.from("projects").insert({
  name: "ZZ-TEST lobby " + new Date().toISOString(), status: "active", strategy_context: "test", session_purpose: "test",
  framing_definitions: THEMES.map((t, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, label: t.label, description: t.description })),
  max_questions: 3, access_mode: "lobby", time_limit_enabled: false,
}).select("id, access_token").single();
if (error || !project) throw error ?? new Error("no project");
const projectId: string = project.id;
console.log("created throwaway project", projectId);

const received: Record<string, number> = {};
const t0Box = { t: 0 };
async function subscriber(name: string) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const channel = client.channel(`project-timer:${projectId}`);
  await new Promise<void>((resolve, reject) => {
    channel.on("broadcast", { event: "timer_started" }, (m) => { received[name] = Date.now() - t0Box.t; console.log(`${name} received`, JSON.stringify(m.payload)); })
      .subscribe((status) => { if (status === "SUBSCRIBED") resolve(); else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) reject(new Error(`${name}: ${status}`)); });
  });
  console.log(name, "subscribed");
  return client;
}
const a = await subscriber("participant-A");
const b = await subscriber("participant-B");
t0Box.t = Date.now();
await broadcastProjectTimerStarted(projectId, new Date().toISOString());
await new Promise((r) => setTimeout(r, 3000));
console.log(JSON.stringify({ projectId, receivedAfterMs: received, bothReceived: Object.keys(received).length === 2 }));
await a.removeAllChannels(); await b.removeAllChannels();
process.exit(Object.keys(received).length === 2 ? 0 : 1);
