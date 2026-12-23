import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayKey } from "../day";
import { addDays } from "../day-data/build";
import { loadDay } from "../day-data/load";
import type { DayData } from "../day-data/types";
import type { TapBody } from "../day-data/taps";
import { loadEvents } from "../calendar/sync";
import { denverHour, mondayOf } from "../reviews";
import { sendTap } from "@/app/(app)/day-actions";
import { addEvent, changeEvent, removeEvent } from "@/app/(app)/calendar-actions";
import { tapId } from "./tap-id";
import { CLAUDE_SOURCE, type ClaudeBy } from "./source-token";
import { isToolName, planLog, planTopThree, snapshot, type Source } from "./tools";

/** What a tool call returns to Claude, and what the person sees under its message. */
export type ToolOutcome = { result: unknown; receipt?: { action_id: string; text: string; undoable: boolean }; proposal?: string };

type Ctx = { sb: SupabaseClient; userId: string; source: Source };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Logs a tool call to claude_actions (every call, from any Claude). */
async function record(ctx: Ctx, tool: string, input: unknown, ok: boolean, result: unknown, summary = "", undo: TapBody[] | null = null): Promise<string | null> {
  const { data } = await ctx.sb
    .from("claude_actions")
    .insert({ source: ctx.source, tool, input: input ?? {}, result: (result ?? {}) as object, ok, summary: summary.slice(0, 200), undo })
    .select("id")
    .single();
  return data?.id ?? null;
}

/**
 * Runs taps through the same path as the app, one at a time, as made by this Claude. Each tap's
 * ID comes from the seed, so running the list again (a retry) adds nothing twice. Returns how
 * many went through, and the problem if one didn't.
 */
async function runTaps(ctx: Ctx, taps: TapBody[], seed: string): Promise<{ done: number; problem: string | null }> {
  const by: ClaudeBy = { source: ctx.source, token: CLAUDE_SOURCE };
  for (let i = 0; i < taps.length; i++) {
    let r = await sendTap({ ...taps[i], id: tapId(seed, i), day: dayKey(), at: Date.now() } as Parameters<typeof sendTap>[0], by);
    if (!r.ok && !r.stale) r = await sendTap({ ...taps[i], id: tapId(seed, i), day: dayKey(), at: Date.now() } as Parameters<typeof sendTap>[0], by);
    if (!r.ok) return { done: i, problem: r.error ?? "That didn't save." };
  }
  return { done: taps.length, problem: null };
}

/** Does a plan's taps; if one fails partway, takes back the ones that went through. */
async function doPlan(ctx: Ctx, plan: { taps: TapBody[]; undo: TapBody[] | null }): Promise<string | null> {
  const seed = crypto.randomUUID();
  const r = await runTaps(ctx, plan.taps, seed);
  if (!r.problem) return null;
  if (r.done > 0 && plan.undo) await runTaps(ctx, plan.undo.slice(0, r.done), `${seed}:back`);
  return r.problem;
}

/** Today's and this week's calendar events, marking which ones Claude may change. */
async function events(ctx: Ctx, from: string, to: string) {
  const a = await loadEvents(ctx.sb, from, to, "week");
  return a.events.map((e) => ({
    event_id: e.id,
    title: e.title,
    day: e.startDay,
    all_day: e.allDay,
    starts: e.startsAt,
    ends: e.endsAt,
    can_change: e.source === "life",
    ...(e.source === "feed" ? { note: "a calendar-feed event (school, the kids' schedule); it can't be changed here" } : {}),
  }));
}

/** Runs one tool for the signed-in person. Every call is recorded, success or not. */
export async function runTool(ctx: Ctx, name: string, input: Record<string, unknown>): Promise<ToolOutcome> {
  if (!isToolName(name)) {
    await record(ctx, String(name).slice(0, 60), input, false, { error: "Unknown tool." });
    return { result: { error: "Unknown tool." } };
  }
  const today = dayKey();
  const fail = async (error: string) => {
    await record(ctx, name, input, false, { error });
    return { result: { error } };
  };
  try {
    switch (name) {
      case "get_today": {
        const d = await loadDay(ctx.sb, today);
        const recent = await ctx.sb.from("claude_actions").select("id, summary, created_at, undone_at, undo").eq("day", today).eq("ok", true).order("created_at", { ascending: false }).limit(10);
        const result = { ...snapshot(d), events: await events(ctx, today, today), recent_actions: (recent.data ?? []).filter((a) => a.summary).map((a) => ({ action_id: a.id, did: a.summary, undone: Boolean(a.undone_at), can_undo: Boolean(a.undo) && !a.undone_at })) };
        await record(ctx, name, input, true, { ok: true });
        return { result };
      }
      case "get_week": {
        const d = await loadDay(ctx.sb, today);
        const monday = mondayOf(today);
        const result = { week_of: monday, habit_grid: d.week.map((w) => ({ habit: w.label ?? w.key, days: w.days })), goals: snapshot(d).goals, events: await events(ctx, monday, addDays(monday, 6)) };
        await record(ctx, name, input, true, { ok: true });
        return { result };
      }
      case "get_history": {
        const from = clean(input.from, 10);
        const to = clean(input.to, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return fail("Give a from and to date, YYYY-MM-DD.");
        if (from < addDays(to, -91)) return fail("Up to 92 days at a time.");
        const { data, error } = await ctx.sb.from("day_summaries").select("day, key, value, target, met").gte("day", from).lte("day", to).order("day").limit(2000);
        if (error) throw error;
        await record(ctx, name, input, true, { rows: data?.length ?? 0 });
        return { result: { days: data ?? [], note: "key 'day' is the whole day; h:<id> keys are the user's own habits (names in get_today)" } };
      }
      case "log_habit": {
        const d = await loadDay(ctx.sb, today);
        const plan = planLog(d, input, denverHour());
        if ("error" in plan) return fail(plan.error);
        const problem = await doPlan(ctx, plan);
        if (problem) return fail(problem);
        const id = await record(ctx, name, input, true, { ok: true }, plan.summary, plan.undo);
        return { result: { ok: true, did: plan.summary, action_id: id }, receipt: id ? { action_id: id, text: plan.summary, undoable: Boolean(plan.undo) } : undefined };
      }
      case "set_top_three": {
        const d = await loadDay(ctx.sb, today);
        const plan = planTopThree(d, input.items);
        if ("error" in plan) return fail(plan.error);
        const problem = await doPlan(ctx, plan);
        if (problem) return fail(problem);
        const id = await record(ctx, name, input, true, { ok: true }, plan.summary, plan.undo);
        return { result: { ok: true, did: plan.summary, action_id: id }, receipt: id ? { action_id: id, text: plan.summary, undoable: Boolean(plan.undo) } : undefined };
      }
      case "undo_log": {
        const r = await undoAction(ctx, clean(input.action_id, 40));
        if (!r.ok) return fail(r.error);
        await record(ctx, name, input, true, { ok: true }, `Undid: ${r.summary}`);
        return { result: { ok: true, undid: r.summary } };
      }
      case "add_event": {
        const allDay = input.all_day === true || !input.start;
        const r = await addEvent({ title: clean(input.title, 120), day: clean(input.day, 10), allDay, start: allDay ? undefined : clean(input.start, 5), end: allDay ? undefined : clean(input.end, 5) || clean(input.start, 5), location: clean(input.location, 120) || undefined });
        if (!r.ok) return fail(r.error);
        const summary = `Added “${clean(input.title, 80)}” on ${clean(input.day, 10)}${allDay ? "" : ` at ${clean(input.start, 5)}`}`;
        const id = await record(ctx, name, input, true, { ok: true, clash: r.clash }, summary);
        return { result: { ok: true, did: summary, clash: r.clash }, receipt: id ? { action_id: id, text: summary, undoable: false } : undefined };
      }
      case "move_event": {
        const eid = clean(input.event_id, 40);
        if (!UUID.test(eid)) return fail("That event wasn't found.");
        const { data: ev } = await ctx.sb.from("events").select("title, source").eq("id", eid).maybeSingle();
        if (!ev) return fail("That event wasn't found.");
        if (ev.source !== "life") return fail("That's a calendar-feed event (school, the kids' schedule). It can't be changed here; change it at its source.");
        const r = await changeEvent(eid, { title: ev.title, day: clean(input.day, 10), allDay: false, start: clean(input.start, 5), end: clean(input.end, 5) }, true);
        if (!r.ok) return fail(r.error);
        const summary = `Moved “${ev.title}” to ${clean(input.day, 10)} at ${clean(input.start, 5)}`;
        const id = await record(ctx, name, input, true, { ok: true, clash: r.clash }, summary);
        return { result: { ok: true, did: summary, clash: r.clash }, receipt: id ? { action_id: id, text: summary, undoable: false } : undefined };
      }
      case "remove_event": {
        const eid = clean(input.event_id, 40);
        if (!UUID.test(eid)) return fail("That event wasn't found.");
        const { data: ev } = await ctx.sb.from("events").select("title, source").eq("id", eid).maybeSingle();
        if (!ev) return fail("That event wasn't found.");
        if (ev.source !== "life") return fail("That's a calendar-feed event. It can't be removed here.");
        const r = await removeEvent(eid);
        if (!r.ok) return fail(r.error);
        const summary = `Removed “${ev.title}”`;
        const id = await record(ctx, name, input, true, { ok: true }, summary);
        return { result: { ok: true, did: summary }, receipt: id ? { action_id: id, text: summary, undoable: false } : undefined };
      }
      case "propose_change": {
        const kind = input.kind === "experiment" || input.kind === "goal" || input.kind === "reach_out" ? input.kind : null;
        const title = clean(input.title, 80);
        if (!kind || !title) return fail("Say what kind of suggestion and its name.");
        const payload: Record<string, unknown> = { title, why: clean(input.why, 200) };
        if (kind === "experiment") payload.plan = clean(input.plan, 300);
        if (kind === "goal") payload.period = input.period === "month" || input.period === "year" ? input.period : "week";
        if (kind === "reach_out") {
          payload.how = clean(input.how, 20);
          const n = Number(input.every_days);
          payload.every_days = Number.isInteger(n) && n >= 1 && n <= 365 ? n : 14;
        }
        const { data, error } = await ctx.sb.from("claude_proposals").insert({ kind, payload }).select("id").single();
        if (error) throw error;
        await record(ctx, name, input, true, { proposal: data.id }, `Suggested: ${title}`);
        return { result: { ok: true, shown_as_card: true, note: "Nothing changes until the user accepts it." }, proposal: data.id };
      }
      case "remember": {
        const note = clean(input.note, 200);
        if (!note) return fail("What should be remembered?");
        const { data, error } = await ctx.sb.from("claude_memory").insert({ note, added_by: ctx.source }).select("id").single();
        if (error) throw error;
        const summary = `Remembered: ${note}`;
        const id = await record(ctx, name, input, true, { note_id: data.id }, summary);
        return { result: { ok: true, note_id: data.id }, receipt: id ? { action_id: id, text: summary, undoable: false } : undefined };
      }
      case "forget": {
        const nid = clean(input.note_id, 40);
        if (!UUID.test(nid)) return fail("That note wasn't found.");
        const { data, error } = await ctx.sb.from("claude_memory").update({ removed_at: new Date().toISOString() }).eq("id", nid).is("removed_at", null).select("note");
        if (error) throw error;
        if (!data?.length) return fail("That note wasn't found.");
        const summary = `Forgot: ${data[0].note}`;
        const id = await record(ctx, name, input, true, { ok: true }, summary);
        return { result: { ok: true }, receipt: id ? { action_id: id, text: summary, undoable: false } : undefined };
      }
    }
  } catch {
    return fail("That didn't work just now. Try again in a moment.");
  }
}

/** Takes back one of today's actions: runs its undo taps and marks it undone. */
export async function undoAction(ctx: Ctx, actionId: string): Promise<{ ok: true; summary: string } | { ok: false; error: string }> {
  if (!UUID.test(actionId)) return { ok: false, error: "That action wasn't found." };
  const { data: a } = await ctx.sb.from("claude_actions").select("id, summary, undo, undone_at, day").eq("id", actionId).maybeSingle();
  if (!a) return { ok: false, error: "That action wasn't found." };
  if (a.undone_at) return { ok: false, error: "That was already undone." };
  if (!Array.isArray(a.undo) || a.undo.length === 0 || a.undo.length > 50) return { ok: false, error: "That one can't be undone here." };
  if (a.day !== dayKey()) return { ok: false, error: "Only today's actions can be undone." };
  // The undo taps' IDs come from the action, so a second press (or a retry after a failure)
  // can't take anything back twice. It's marked undone only once every tap has gone through.
  const r = await runTaps(ctx, a.undo as TapBody[], `undo:${actionId}`);
  if (r.problem) return { ok: false, error: `${r.problem} Press Undo again to finish.` };
  await ctx.sb.from("claude_actions").update({ undone_at: new Date().toISOString() }).eq("id", actionId).is("undone_at", null);
  return { ok: true, summary: a.summary };
}

export type { Ctx };
export type { DayData };
