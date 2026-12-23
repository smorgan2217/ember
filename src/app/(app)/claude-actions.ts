"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayKey } from "@/lib/day";
import { loadDay } from "@/lib/day-data/load";
import { instructionsFor } from "@/lib/claude/instructions";
import { costCents, quickReplies, snapshot, TOOLS } from "@/lib/claude/tools";
import { runTool, undoAction } from "@/lib/claude/run";
import { converse, MAX_ROUNDS, toTurns, type ApiMessage, type ApiReply } from "@/lib/claude/loop";
import { denverHour } from "@/lib/reviews";
import { denverToUtc } from "@/lib/google/map";
import { addIdea } from "./experiment-actions";
import { addGoal } from "./goal-actions";
import { addPerson } from "./people-actions";

export type Receipt = { action_id: string; text: string; undoable: boolean; undone?: boolean };
export type Proposal = { id: string; kind: "experiment" | "goal" | "reach_out"; payload: Record<string, unknown>; status: "open" | "accepted" | "dismissed" };
export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; receipts: Receipt[]; proposals: string[]; createdAt: string };
export type Chat = { messages: ChatMessage[]; proposals: Record<string, Proposal>; spend: { cents: number; capCents: number }; quick: string[]; ready: boolean; note?: string };

const MODEL = process.env.EMBER_CLAUDE_MODEL || "claude-sonnet-5-5";
const missing = (e: unknown) => ["42P01", "PGRST205", "42703"].includes((e as { code?: string } | null)?.code ?? "");
const NEEDS_0014 = "Claude needs Ember's database update 0014. Apply it in Supabase, then try again.";

/** Midnight Mountain Time on the 1st of this month, as a UTC timestamp (the cap counts by calendar month). */
const monthStart = (today: string) => denverToUtc(`${today.slice(0, 7)}-01`, "00:00").toISOString();

async function spendNow(sb: Awaited<ReturnType<typeof createClient>>, userId: string, today: string) {
  const [usage, prof] = await Promise.all([
    sb.from("claude_usage").select("cost_cents").gte("created_at", monthStart(today)).limit(5000),
    sb.from("profiles").select("claude_cap_cents").eq("user_id", userId).maybeSingle(),
  ]);
  const cents = (usage.data ?? []).reduce((a, r) => a + Number(r.cost_cents), 0);
  return { cents: Math.round(cents * 100) / 100, capCents: Number(prof.data?.claude_cap_cents ?? 1000), error: usage.error };
}

/** The chat as the Claude panel shows it: recent messages, their suggestion cards, spend and quick replies. */
export async function getChat(): Promise<Chat> {
  const user = await requireUser();
  const sb = await createClient();
  const today = dayKey();
  const [msgs, d, spend] = await Promise.all([
    sb.from("claude_messages").select("id, role, content, receipts, proposals, created_at").order("created_at", { ascending: false }).limit(40),
    loadDay(sb, today),
    spendNow(sb, user.id, today),
  ]);
  const quick = quickReplies(denverHour(), d);
  if (msgs.error) return { messages: [], proposals: {}, spend: { cents: 0, capCents: 1000 }, quick, ready: false, note: missing(msgs.error) ? NEEDS_0014 : "Claude couldn't load just now." };
  const messages: ChatMessage[] = (msgs.data ?? []).reverse().map((m) => ({ id: m.id, role: m.role, content: m.content, receipts: m.receipts ?? [], proposals: m.proposals ?? [], createdAt: m.created_at }));
  const ids = messages.flatMap((m) => m.proposals);
  const actionIds = messages.flatMap((m) => m.receipts.map((r) => r.action_id));
  const [props, acts] = await Promise.all([
    ids.length ? sb.from("claude_proposals").select("id, kind, payload, status").in("id", ids) : Promise.resolve({ data: [] as Proposal[] }),
    actionIds.length ? sb.from("claude_actions").select("id, undone_at").in("id", actionIds) : Promise.resolve({ data: [] as { id: string; undone_at: string | null }[] }),
  ]);
  const undone = new Set((acts.data ?? []).filter((a) => a.undone_at).map((a) => a.id));
  for (const m of messages) m.receipts = m.receipts.map((r) => ({ ...r, undone: undone.has(r.action_id) }));
  const proposals: Record<string, Proposal> = {};
  for (const p of (props.data ?? []) as Proposal[]) proposals[p.id] = p;
  return { messages, proposals, spend: { cents: spend.cents, capCents: spend.capCents }, quick, ready: Boolean(process.env.ANTHROPIC_API_KEY) };
}


/** One call to the Anthropic Messages API (server side; the key never reaches the browser). */
async function callClaude(system: string, messages: ApiMessage[]): Promise<ApiReply> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 1024, system, messages, tools: TOOLS }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const j = await res.json();
  return { content: j.content ?? [], stop: j.stop_reason ?? "end_turn", usage: j.usage ?? { input_tokens: 0, output_tokens: 0 } };
}

/**
 * Sends a message to Claude: saves it, gives Claude today's state, the memory list and the last 20
 * messages, lets it use its tools (each call logged), and saves its reply with receipts and
 * suggestion cards.
 */
export async function sendClaudeMessage(text: string): Promise<{ ok: true; chat: Chat } | { ok: false; error: string; chat?: Chat }> {
  const user = await requireUser();
  const sb = await createClient();
  const today = dayKey();
  const message = typeof text === "string" ? text.trim().slice(0, 2000) : "";
  if (!message) return { ok: false, error: "Type a message." };
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "Claude isn't set up yet: the Anthropic key is missing in Vercel." };

  const spend = await spendNow(sb, user.id, today);
  if (spend.error) return { ok: false, error: missing(spend.error) ? NEEDS_0014 : "Claude couldn't start just now. Try again." };
  if (spend.cents >= spend.capCents) return { ok: false, error: `This month's Claude limit ($${(spend.capCents / 100).toFixed(2)}) is used up. It resets on the 1st.` };

  const saved = await sb.from("claude_messages").insert({ role: "user", content: message });
  if (saved.error) return { ok: false, error: missing(saved.error) ? NEEDS_0014 : "That didn't send. Try again." };

  const [history, memory, d] = await Promise.all([
    sb.from("claude_messages").select("role, content").order("created_at", { ascending: false }).limit(20),
    sb.from("claude_memory").select("id, note, created_at").is("removed_at", null).order("created_at", { ascending: false }).limit(40),
    loadDay(sb, today),
  ]);
  const now = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date());
  const system = [
    instructionsFor(user.firstName ?? ""),
    `It is ${now} (Mountain Time). Today is ${today}.`,
    `Memory (notes you keep; ids for forget):\n${(memory.data ?? []).map((m) => `- [${m.id}] ${m.note}`).join("\n") || "- (none yet)"}`,
    `Today's state (fresh from the dashboard):\n${JSON.stringify(snapshot(d))}`,
    "Calendar events and recent actions come from get_today. If the person sent a message that got no reply and then sent it again, it appears twice: log it once (check recent_actions), or ask. Keep replies short. After you take an action, say what you did in a few words; the dashboard shows a receipt with Undo.",
  ].join("\n\n");

  // The last 20 messages, oldest first, as turns that alternate.
  const convo = toTurns((history.data ?? []).reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content })));
  const ctx = { sb, userId: user.id, source: "claude_dashboard" as const };
  // Usage is saved after every round, and the cap checked again before the next one.
  let spent = spend.cents;
  const { reply, receipts, proposals } = await converse(
    convo,
    (messages) => callClaude(system, messages),
    (name, toolInput) => runTool(ctx, name, toolInput),
    MAX_ROUNDS,
    async (inTok, outTok) => {
      const c = costCents(inTok, outTok);
      spent += c;
      await sb.from("claude_usage").insert({ model: MODEL, input_tokens: inTok, output_tokens: outTok, cost_cents: c });
      return spent < spend.capCents;
    },
  );
  if (!reply && !receipts.length && !proposals.length) {
    revalidatePath("/", "layout");
    return { ok: false, error: "Claude couldn't answer just now. Try again in a moment.", chat: await getChat() };
  }
  await sb.from("claude_messages").insert({ role: "assistant", content: (reply || "Done.").slice(0, 8000), receipts, proposals });
  revalidatePath("/", "layout");
  return { ok: true, chat: await getChat() };
}

/** Undo from a receipt (today's actions only). */
export async function undoClaudeAction(actionId: string): Promise<{ ok: true; chat: Chat } | { ok: false; error: string }> {
  const user = await requireUser();
  const sb = await createClient();
  const r = await undoAction({ sb, userId: user.id, source: "claude_dashboard" }, actionId);
  revalidatePath("/", "layout");
  return r.ok ? { ok: true, chat: await getChat() } : { ok: false, error: r.error };
}

/** Accept or dismiss a suggestion card. Accepting does what it says, through the app's own paths. */
export async function decideProposal(id: string, accept: boolean): Promise<{ ok: true; chat: Chat } | { ok: false; error: string }> {
  await requireUser();
  const sb = await createClient();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "That suggestion wasn't found." };
  const { data: p } = await sb.from("claude_proposals").select("id, kind, payload, status").eq("id", id).maybeSingle();
  if (!p) return { ok: false, error: "That suggestion wasn't found." };
  if (p.status !== "open") return { ok: false, error: "That suggestion was already decided." };
  if (accept) {
    const x = p.payload as Record<string, string | number>;
    const r =
      p.kind === "experiment"
        ? await addIdea({ title: String(x.title ?? ""), why: String(x.why ?? ""), plan: String(x.plan ?? "") })
        : p.kind === "goal"
          ? await addGoal({ title: String(x.title ?? ""), why: String(x.why ?? ""), period: (["week", "month", "year"].includes(String(x.period)) ? x.period : "week") as "week" | "month" | "year", measure: "yesno", habitKey: null, direction: "at_least", target: 1 })
          : await addPerson({ name: String(x.title ?? ""), how: String(x.how ?? ""), everyDays: Number(x.every_days ?? 14) });
    if (!r.ok) return { ok: false, error: r.error };
  }
  // Decided once (the database refuses a second decision); the card's buttons wait while this runs.
  const { error } = await sb.from("claude_proposals").update({ status: accept ? "accepted" : "dismissed" }).eq("id", id).eq("status", "open");
  if (error) return { ok: false, error: "That didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true, chat: await getChat() };
}

/** Settings: Claude's spend this month against the cap (null before update 0014). */
export async function getClaudeSpend(): Promise<{ cents: number; capCents: number } | null> {
  const user = await requireUser();
  const s = await spendNow(await createClient(), user.id, dayKey());
  return s.error ? null : { cents: s.cents, capCents: s.capCents };
}
