"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { addEvent, changeEvent, refreshCalendar, removeEvent } from "@/app/(app)/calendar-actions";
import { clashes, type EventInput } from "@/lib/google/map";
import { kidsDays } from "@/lib/calendar/week";
import { addDays } from "@/lib/day-data/build";
import { bannerLabel, eventsOn, FEED_COLORS, isBanner, rangeLabel, timeLabel, timeLabelFull, type Agenda, type AgendaEvent } from "@/lib/calendar/types";
import { Card, CardHead, LockIcon } from "./parts";
import { SAMPLE } from "./sample";
import { useDay } from "./day-state";
import { HabitRows } from "./habit-cards";

/**
 * Today's calendar (Sprint 2.1): feed events on Today's plan and Next up. Shown at once from what
 * Ember last stored; the calendars are then read again when Today opens and whenever you come
 * back to it (on demand, no scheduled job), and pull to refresh reads them straight away.
 */

type AgendaCtx = { agenda: Agenda | null; now: number; refreshing: boolean; updatedAt: number | null; refresh: (force?: boolean) => Promise<void>; replace: (a: Agenda) => void };
const Ctx = createContext<AgendaCtx | null>(null);

export function AgendaProvider({ initial, children }: { initial?: Agenda; children: ReactNode }) {
  const { data, sample, resync } = useDay();
  const [agenda, setAgenda] = useState<Agenda | null>(initial ?? null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const last = useRef(0);
  const busy = useRef(false);

  const refresh = useCallback(
    async (force = false) => {
      if (sample || !initial || busy.current) return;
      if (!force && Date.now() - last.current < 60_000) return; // opening and focusing can fire together
      busy.current = true;
      last.current = Date.now();
      if (force) setRefreshing(true);
      try {
        const [a] = await Promise.all([refreshCalendar(force), force ? resync() : Promise.resolve()]);
        setAgenda(a);
        setUpdatedAt(Date.now());
      } catch {
        /* offline: keep what's shown */
      } finally {
        busy.current = false;
        setRefreshing(false);
        setNow(Date.now());
      }
    },
    [sample, initial, resync],
  );

  // On opening, on a new day, and on coming back to the app or the window.
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refresh, data.day]);

  return (
    <Ctx.Provider value={{ agenda, now, refreshing, updatedAt, refresh, replace: setAgenda }}>
      <PullToRefresh enabled={!sample && Boolean(initial)} refreshing={refreshing} onRefresh={() => refresh(true)} />
      {children}
    </Ctx.Provider>
  );
}

const PULL_TRIGGER = 64;

/**
 * Pull down at the top of Today to read the calendars and the day again (touch screens). The page
 * itself isn't moved; a round marker follows the pull and spins while it refreshes.
 */
export function PullToRefresh({ enabled, refreshing, onRefresh }: { enabled: boolean; refreshing: boolean; onRefresh: () => void }) {
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const pulled = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const onStart = (e: TouchEvent) => {
      const t = e.target as Element | null;
      // Not from inside the edge menu, a text box, or a card that scrolls on its own.
      if (e.touches.length !== 1 || window.scrollY > 0 || t?.closest("input, textarea, [role=dialog], nav, [data-no-pull], .overflow-y-auto")) return;
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        pulled.current = 0;
        setPull(0);
        return;
      }
      pulled.current = Math.min(110, dy * 0.55);
      setPull(pulled.current);
    };
    const onEnd = () => {
      if (start.current !== null && pulled.current >= PULL_TRIGGER) onRefresh();
      start.current = null;
      pulled.current = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled, onRefresh]);

  const shown = refreshing ? PULL_TRIGGER : pull;
  const ready = pull >= PULL_TRIGGER;
  return (
    <div
      aria-hidden={!refreshing}
      role={refreshing ? "status" : undefined}
      aria-label={refreshing ? "Refreshing" : undefined}
      className="fixed left-1/2 z-50 pointer-events-none"
      style={{
        top: "max(10px, env(safe-area-inset-top))",
        transform: `translate(-50%, ${shown - 48}px)`,
        opacity: Math.min(1, shown / 40),
        transition: pull ? "none" : "transform .35s cubic-bezier(.3,1.3,.5,1), opacity .25s",
      }}
    >
      <div
        className={`w-10 h-10 rounded-full bg-[var(--rail,#050506)] border border-line shadow-[0_6px_24px_rgba(0,0,0,.5)] flex items-center justify-center ${ready || refreshing ? "text-accent" : "text-sub"}`}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className={refreshing ? "animate-spin" : ""}
          style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }}
        >
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
      </div>
    </div>
  );
}

function useAgenda() {
  const v = useContext(Ctx);
  const { data } = useDay();
  if (!v?.agenda) return null;
  return {
    ...v.agenda,
    day: data.day,
    events: eventsOn(v.agenda.events, data.day),
    now: v.now,
    refreshing: v.refreshing,
    updatedAt: v.updatedAt,
    refresh: v.refresh,
    replace: v.replace,
  };
}

/** The refresh button on Today's plan (for computers; the phone can also pull down). */
function RefreshButton({ a }: { a: NonNullable<ReturnType<typeof useAgenda>> }) {
  return (
    <button
      type="button"
      onClick={() => void a.refresh(true)}
      disabled={a.refreshing}
      className="flex items-center gap-1.5 text-xs text-sub hover:text-text min-h-8 -my-1 px-1 rounded-lg"
      aria-label="Refresh calendars"
    >
      <span>{a.refreshing ? "Refreshing…" : a.updatedAt ? `Updated ${timeLabelFull(new Date(a.updatedAt).toISOString())}` : "Refresh"}</span>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        className={a.refreshing ? "animate-spin" : ""}
        aria-hidden="true"
      >
        <path d="M20 12a8 8 0 1 1-2.34-5.66" />
        <path d="M20 4v5h-5" />
      </svg>
    </button>
  );
}

/** The first calendar-feed event one of your own events overlaps, for its note. */
function overlapsFeed(all: AgendaEvent[], e: AgendaEvent): string | null {
  const hit = clashes(
    all.filter((x) => x.source === "feed"),
    e.startsAt,
    e.endsAt,
  );
  return hit.length ? hit[0].title : null;
}

const isOver = (e: AgendaEvent, now: number) => !e.allDay && Date.parse(e.endsAt) <= now;
const isNow = (e: AgendaEvent, now: number) => !isBanner(e) && Date.parse(e.startsAt) <= now && Date.parse(e.endsAt) > now;

function Meta({ e }: { e: AgendaEvent }) {
  return (
    <>
      {e.feedName}
      {e.location ? ` · ${e.location}` : ""}
    </>
  );
}

function NoCalendars({ failing, paused, loadFailed }: { failing?: number; paused?: number; loadFailed?: boolean }) {
  if (loadFailed) return <p className="text-sm text-sub">The calendar didn&apos;t load. Reload the page to try again.</p>;
  return (
    <p className="text-sm text-sub">
      {failing ? "A calendar isn't loading. " : paused ? "Your calendars are paused. " : "No calendars yet. "}
      <Link href="/settings#calendars" className="text-accent font-semibold underline-offset-4 hover:underline">
        {failing || paused ? "See Settings" : "Add one in Settings"}
      </Link>
    </p>
  );
}

/**
 * "Kids with you today", "Kids with you through Sun" or "Kids with you Fri–Sun", from calendars
 * marked "counts as kids' days", for the date card. Nothing when no kids' days are coming up.
 */
export function KidsNote() {
  const v = useContext(Ctx);
  const { data } = useDay();
  if (!v?.agenda) return null;
  const days = Array.from({ length: 7 }, (_, i) => addDays(data.day, i));
  const set = v.agenda.kidsDays ? new Set(v.agenda.kidsDays) : kidsDays(v.agenda.events, days);
  const first = days.findIndex((d) => set.has(d));
  if (first === -1) return null;
  let last = first;
  while (last + 1 < 7 && set.has(days[last + 1])) last++;
  const name = (d: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const text = first === 0 ? (last === 0 ? "Kids with you today." : `Kids with you through ${name(days[last])}.`) : `Kids with you ${name(days[first])}${last > first ? `–${name(days[last])}` : ""}.`;
  return <span className="text-accent font-semibold">{text}</span>;
}

export function PlanCard() {
  const a = useAgenda();
  const [editing, setEditing] = useState<string | null>(null); // "new", or the ID of one of your own events
  const [note, setNote] = useState<string | null>(null);
  if (!a) return <SamplePlan />;
  const hasAny = a.feedCount > 0 || Boolean(a.google);
  const done = (n: string | null) => {
    setEditing(null);
    setNote(n);
  };
  return (
    <Card label="Today's plan" className="gap-1.5! min-h-0">
      <CardHead
        title="Today's plan"
        sample={false}
        right={
          <span className="flex items-center gap-1">
            {hasAny && <RefreshButton a={a} />}
            <button
              type="button"
              aria-label="Add an event"
              aria-expanded={editing === "new"}
              onClick={() => {
                setNote(null);
                setEditing(editing === "new" ? null : "new");
              }}
              className="w-8 h-8 -my-1 rounded-full border border-line flex items-center justify-center text-sub hover:text-text text-lg leading-none"
            >
              +
            </button>
          </span>
        }
      />
      {note && (
        <p role="status" className="text-xs text-[var(--amber)]">
          {note}
        </p>
      )}
      {editing === "new" &&
        (a.google ? (
          <EventEditor day={a.day} onDone={done} replace={a.replace} />
        ) : (
          <p className="text-sm text-sub">
            To add your own events, connect Google in{" "}
            <Link href="/settings#calendars" className="text-accent font-semibold">
              Settings
            </Link>
            . They go in a calendar called Life there.
          </p>
        ))}
      {a.google?.problem && <p className="text-xs text-[var(--amber)]">{a.google.problem}</p>}
      {a.failing > 0 && a.feedCount > 0 && <NoCalendars failing={a.failing} />}
      {!hasAny || a.loadFailed ? (
        <NoCalendars loadFailed={a.loadFailed} paused={a.pausedCount} />
      ) : a.events.length === 0 ? (
        editing !== "new" && <p className="text-sm text-sub">Nothing on the calendar today.</p>
      ) : (
        <ul className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto">
          {a.events.map((e) =>
            editing === e.id ? (
              <li key={e.id}>
                <EventEditor day={a.day} event={e} onDone={done} replace={a.replace} />
              </li>
            ) : (
              <li key={e.id} className={`flex gap-2.5 items-stretch min-h-[44px] max-h-[72px] flex-1 shrink-0 ${isOver(e, a.now) ? "opacity-55" : ""}`}>
                <div className="num w-10 shrink-0 text-[13px] text-sub self-center leading-tight">
                  {isBanner(e) ? <span className="text-[11px]">{bannerLabel(e, a.day)}</span> : timeLabel(e.startsAt)}
                </div>
                {e.source === "life" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNote(null);
                      setEditing(e.id);
                    }}
                    aria-label={`${e.title}, change or remove`}
                    className={`flex-1 min-w-0 rounded-xl px-3 py-1 flex items-center justify-between gap-2 border text-left ${isNow(e, a.now) ? "border-accent-line bg-accent-soft" : "border-line bg-inset"}`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{e.title}</div>
                      <div className="text-xs text-sub truncate">
                        {isNow(e, a.now) ? "Now · " : ""}
                        {e.allDay ? "Life" : rangeLabel(e)}
                        {e.location ? ` · ${e.location}` : ""}
                      </div>
                      {!e.allDay && overlapsFeed(a.events, e) && <div className="text-xs text-[var(--amber)] truncate">Overlaps {overlapsFeed(a.events, e)}</div>}
                    </div>
                  </button>
                ) : (
                  <div
                    className={`flex-1 min-w-0 rounded-xl pl-3 pr-3 py-1 flex items-center justify-between gap-2 border ${isNow(e, a.now) ? "border-accent-line bg-accent-soft" : "border-line"}`}
                    style={{ borderLeft: `3px solid ${FEED_COLORS[e.color].hex}` }}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{e.title}</div>
                      <div className="text-xs text-sub truncate">
                        {isNow(e, a.now) ? "Now · " : ""}
                        <Meta e={e} />
                      </div>
                    </div>
                    <LockIcon label={`From ${e.feedName}, read-only`} />
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}
      <PlanHabits />
    </Card>
  );
}

/** "15:00" style, Mountain Time, for the time boxes. */
const hhmm = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Denver", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/** The next whole hour from now, Mountain Time, and the hour after (for a new event). */
function nextHour(): [string, string] {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Denver", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const s = Math.min(h + 1, 22);
  return [`${String(s).padStart(2, "0")}:00`, `${String(s + 1).padStart(2, "0")}:00`];
}

/**
 * Adding or changing one of your own events, opened in place in Today's plan. Saves to the Life
 * calendar in Google first; a note says if it overlaps something else.
 */
export function EventEditor({
  day,
  event,
  onDone,
  replace,
  preset,
}: {
  day: string;
  event?: AgendaEvent;
  onDone: (note: string | null) => void;
  replace: (a: Agenda) => void;
  /** A start and end for a new event (tapping an empty time on Week). */
  preset?: { start: string; end: string };
}) {
  const [start0, end0] = preset ? [preset.start, preset.end] : nextHour();
  // An event keeps its own day; one spanning days (a trip, an overnight) can be renamed here, not re-timed.
  const spans = Boolean(event && event.startDay !== event.endDay);
  const [original] = useState<EventInput>(() => ({
    title: event?.title ?? "",
    day: event?.startDay ?? day,
    allDay: event?.allDay ?? false,
    start: event && !event.allDay ? hhmm(event.startsAt) : start0,
    end: event && !event.allDay ? hhmm(event.endsAt) : end0,
    location: event?.location ?? "",
  }));
  const [v, setV] = useState<EventInput>(original);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof EventInput>(k: K, val: EventInput[K]) => setV((x) => ({ ...x, [k]: val }));
  const timesChanged = !spans && (v.allDay !== original.allDay || v.start !== original.start || v.end !== original.end);
  const run = (fn: () => Promise<{ ok: true; agenda: Agenda; clash: string | null } | { ok: false; error: string }>, saved: string) =>
    start(async () => {
      setError(null);
      const r = await fn().catch(() => ({ ok: false as const, error: "That didn't save. Check your connection and try again." }));
      if (!r.ok) return setError(r.error);
      replace(r.agenda);
      onDone(r.clash ? `${saved} ${r.clash}` : null);
    });

  return (
    <form
      className="rounded-xl border border-accent-line bg-accent-soft p-2.5 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => (event ? changeEvent(event.id, v, timesChanged) : addEvent(v)), "Saved.");
      }}
    >
      <input className="field" placeholder="What's happening?" value={v.title} maxLength={300} onChange={(e) => set("title", e.target.value)} autoFocus aria-label="Event name" />
      {spans ? (
        <p className="text-xs text-sub">This runs over more than one day. Change its dates in Google Calendar; you can rename it here.</p>
      ) : (
        <>
          <label className="flex items-center gap-2 text-sm min-h-9 self-start">
            <input type="checkbox" role="switch" className="w-5 h-5 accent-[var(--accent)]" checked={v.allDay} onChange={(e) => set("allDay", e.target.checked)} />
            All day
          </label>
          {!v.allDay && (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <input type="time" className="field min-w-0 w-full! px-2!" value={v.start} onChange={(e) => set("start", e.target.value)} aria-label="Starts" />
              <span className="text-sub text-sm">to</span>
              <input type="time" className="field min-w-0 w-full! px-2!" value={v.end} onChange={(e) => set("end", e.target.value)} aria-label="Ends" />
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="flex-1 min-w-[160px]">Remove “{event?.title}”? It goes from Google too.</span>
          <button type="button" className="btn-quiet" onClick={() => setConfirming(false)}>
            Keep
          </button>
          <button type="button" className="btn-quiet text-danger" disabled={pending} onClick={() => run(() => removeEvent(event!.id), "Removed.")}>
            Remove
          </button>
        </div>
      ) : (
        <div className="flex gap-2 justify-end">
          {event && (
            <button type="button" className="btn-quiet mr-auto text-danger" onClick={() => setConfirming(true)}>
              Remove
            </button>
          )}
          <button type="button" className="btn-quiet" onClick={() => onDone(null)}>
            Cancel
          </button>
          <button type="submit" className="btn-accent" disabled={pending}>
            {pending ? "Saving…" : event ? "Save" : "Add"}
          </button>
        </div>
      )}
    </form>
  );
}

export function NextUpCard() {
  const a = useAgenda();
  if (!a) return <SampleNextUp />;
  const coming = a.events.filter((e) => (isBanner(e) ? Date.parse(e.startsAt) > a.now : Date.parse(e.endsAt) > a.now) && !e.allDay).slice(0, 2);
  return (
    <Card label="Next up">
      <CardHead title="Next up" sample={false} />
      {a.feedCount === 0 || a.loadFailed ? (
        <NoCalendars loadFailed={a.loadFailed} paused={a.pausedCount} />
      ) : coming.length === 0 ? (
        <p className="text-sm text-sub">Nothing else on the calendar today.</p>
      ) : (
        coming.map((e) => (
          <div key={e.id} className="flex items-center justify-between gap-2 min-h-9">
            <div className="min-w-0 flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: FEED_COLORS[e.color].hex }} />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{e.title}</div>
                <div className="text-xs text-sub truncate">
                  {isNow(e, a.now) ? "Now" : timeLabelFull(e.startsAt)} · <Meta e={e} />
                </div>
              </div>
            </div>
            {e.source === "feed" && <LockIcon label={`From ${e.feedName}, read-only`} />}
          </div>
        ))
      )}
    </Card>
  );
}

/** The layout preview's sample plan (labelled sample). */
function SamplePlan() {
  return (
    <Card label="Today's plan" className="gap-1.5! min-h-0">
      <CardHead title="Today's plan" right="Lock = feed" />
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto">
        {SAMPLE.plan.map((ev) => (
          <div key={ev.time + ev.title} className="flex gap-2.5 items-stretch min-h-[44px] max-h-[72px] flex-1 shrink-0">
            <div className="num w-10 shrink-0 text-[13px] text-sub self-center">{ev.time}</div>
            <div
              className={`flex-1 min-w-0 rounded-xl px-3 py-1 flex items-center justify-between gap-2 border ${
                ev.kind === "suggested" ? "bg-accent-soft border-accent-line shadow-[0_0_26px_-8px_var(--glow-lg)]" : ev.kind === "feed" ? "border-line" : "bg-inset border-line"
              }`}
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{ev.title}</div>
                <div className="text-xs text-sub truncate">{ev.meta}</div>
              </div>
              {ev.kind === "feed" && <LockIcon label="Read-only feed event" />}
            </div>
          </div>
        ))}
      </div>
      <PlanHabits />
    </Card>
  );
}

function SampleNextUp() {
  const items = SAMPLE.plan.filter((e) => e.kind !== "own").slice(0, 2);
  return (
    <Card label="Next up">
      <CardHead title="Next up" />
      {items.map((ev) => (
        <div key={ev.title} className="flex items-center justify-between gap-2 min-h-9">
          <div className="min-w-0">
            <div className="text-sm font-semibold">{ev.title}</div>
            <div className="text-xs text-sub">
              {ev.time} · {ev.meta}
            </div>
          </div>
          {ev.kind === "feed" && <LockIcon label="Read-only feed event" />}
        </div>
      ))}
    </Card>
  );
}

/** Your own habits at the foot of Today's plan, as in the approved design (computer only). */
function PlanHabits() {
  const { data } = useDay();
  if (!data.habits.length) return null;
  return (
    <div className="pt-2 mt-auto border-t border-line flex flex-col gap-1.5 shrink-0 max-h-[45%] min-h-0">
      <span className="label text-sub">Habits</span>
      <div className="min-h-0 overflow-y-auto">
        <HabitRows />
      </div>
    </div>
  );
}
