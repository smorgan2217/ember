"use client";

import { ReviewCard, SavedReview, useOpenReview } from "@/components/reviews/review-card";
import { weekLabel as reviewWeekLabel, type Review } from "@/lib/reviews";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { addLateEntry, getPastDay, type LateBody } from "@/app/(app)/day-actions";
import { LATE_ENTRY_DAYS, MEAL_LABEL, MEALS, type MealState } from "@/lib/day-data/types";
import { changeEvent, refreshWeek } from "@/app/(app)/calendar-actions";
import { EventEditor, PullToRefresh } from "@/components/today/agenda";
import { useDay } from "@/components/today/day-state";
import { LockIcon } from "@/components/today/parts";
import { addDays } from "@/lib/day-data/build";
import { weekColor, weekLabel, type DayData } from "@/lib/day-data/types";
import { GoalList, habitOptions } from "@/components/goals/goals";
import type { Goal } from "@/lib/goals";

type SaveFn = ReturnType<typeof useDay>["save"];
import { denverToUtc } from "@/lib/google/map";
import { FEED_COLORS, WINDOW_AFTER, WINDOW_BEFORE, bannerLabel, isBanner, rangeLabel, timeLabelFull, type Agenda, type AgendaEvent } from "@/lib/calendar/types";
import { allDayBars, dropTarget, hhmmOf, hourRange, kidsDays, placeDay, pieceOn, weekDays } from "@/lib/calendar/week";

/**
 * The Week view (Sprint 2.3, Seth's pick on December 19, 2026: "I like A. But it would be nice to
 * be able to switch between A and B."). Layout A, a time grid, is the default; B, day lanes, is
 * the other. The choice is remembered on this device. On the phone, A is a three-day grid with a
 * week strip and B is a list of days. Your own events can be dragged to a new time or day (on a
 * touch screen, press and hold first); calendar-feed events are locked. Tapping an event opens it
 * in place; tapping an empty time adds an event there.
 */

export type WeekLayout = "grid" | "lanes";
export const WEEK_LAYOUT_COOKIE = "ember-week-layout";

type Props = { monday: string; today: string; initial: Agenda; grid: DayData["week"] | null; goals?: Goal[] | null; review?: Review | null; layout: WeekLayout };
type Editing = { kind: "event"; id: string } | { kind: "new"; day: string; start: string; end: string } | null;

const DAY_NAME = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dateNum = (d: string) => Number(d.slice(8));
const monthName = (d: string) => new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function WeekView({ monday, today, initial, grid, goals: otherGoals, review: otherReview, layout: initialLayout }: Props) {
  const { data, sample, save } = useDay();
  const [agenda, setAgenda] = useState(initial);
  const [layout, setLayout] = useState<WeekLayout>(initialLayout);
  const [editing, setEditing] = useState<Editing>(null);
  const [note, setNote] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lateDay, setLateDay] = useState<string | null>(null);
  const days = useMemo(() => weekDays(monday), [monday]);
  const picker = useMemo(
    () => ({
      can: (d: string) => !sample && d < today && d >= addDays(today, -LATE_ENTRY_DAYS),
      pick: (d: string) => {
        setEditing(null);
        setLateDay((cur) => (cur === d ? null : d));
      },
    }),
    [sample, today],
  );
  const isThisWeek = days.includes(today);
  const habits = isThisWeek ? data.week : (grid ?? []);
  const kids = useMemo(() => (agenda.kidsDays ? new Set(agenda.kidsDays) : kidsDays(agenda.events, days)), [agenda.events, agenda.kidsDays, days]);
  const outside = days[0] < addDays(today, -WINDOW_BEFORE) || days[6] > addDays(today, WINDOW_AFTER);
  const busy = useRef(false);
  const moving = useRef(0); // moves still saving; a refresh then would put events back where they were

  const refresh = useCallback(
    async (force = false) => {
      if (sample || busy.current || moving.current > 0) return;
      busy.current = true;
      if (force) setRefreshing(true);
      try {
        setAgenda(await refreshWeek(monday, force));
      } catch {
        /* offline: keep what's shown */
      } finally {
        busy.current = false;
        setRefreshing(false);
      }
    },
    [monday, sample],
  );

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const chooseLayout = (l: WeekLayout) => {
    setLayout(l);
    document.cookie = `${WEEK_LAYOUT_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  };

  /** Moves one of your own events to a new time or day: shown at once, saved to Google, put back if it fails. */
  const move = async (e: AgendaEvent, to: { day: string; start: string; end: string }) => {
    const startsAt = denverToUtc(to.day, to.start).toISOString();
    const endsAt = denverToUtc(to.day, to.end).toISOString();
    setAgenda((a) => ({ ...a, events: a.events.map((x) => (x.id === e.id ? { ...x, startsAt, endsAt, startDay: to.day, endDay: to.day } : x)) }));
    setNote(null);
    if (sample) return;
    moving.current++;
    const r = await changeEvent(e.id, { title: e.title, day: to.day, allDay: false, start: to.start, end: to.end, location: e.location }, true).catch(() => ({
      ok: false as const,
      error: "That didn't save. Check your connection and try again.",
    }));
    moving.current--;
    if (!r.ok) {
      setAgenda((a) => ({ ...a, events: a.events.map((x) => (x.id === e.id ? e : x)) })); // only this event goes back
      setNote(r.error);
      return;
    }
    if (r.clash) setNote(`Moved. ${r.clash}`);
    if (moving.current === 0) void refresh();
  };

  const openNew = (day: string, minutes: number) => {
    const start = Math.min(22 * 60 + 30, Math.max(0, Math.round(minutes / 30) * 30));
    setNote(null);
    setEditing({ kind: "new", day, start: hhmmOf(start), end: hhmmOf(Math.min(23 * 60 + 59, start + 60)) });
  };
  const open = (e: AgendaEvent) => {
    setNote(null);
    setEditing(editing?.kind === "event" && editing.id === e.id ? null : { kind: "event", id: e.id });
  };

  const selected = editing?.kind === "event" ? agenda.events.find((e) => e.id === editing.id) : undefined;
  const editDay = editing?.kind === "new" ? editing.day : selected?.startDay;
  const panel = (
    <DetailPanel
      editing={editing}
      selected={selected}
      note={note}
      google={Boolean(agenda.google)}
      onDone={(n) => {
        setEditing(null);
        setNote(n);
        void refresh(true);
      }}
      onClose={() => setEditing(null)}
    />
  );
  const prev = addDays(monday, -7);
  const next = addDays(monday, 7);

  return (
    <PickDay.Provider value={picker}>
    <main className="flex flex-col gap-3 min-[1100px]:h-[calc(100dvh-40px)]">
      <PullToRefresh enabled={!sample} refreshing={refreshing} onRefresh={() => refresh(true)} />
      <header className="flex items-center gap-2 flex-wrap">
        <h1 className="num text-[26px] sm:text-[30px] font-bold leading-none mr-1">
          Week{" "}
          <span className="text-accent">
            {monthName(days[0])} {dateNum(days[0])}–{monthName(days[6]) !== monthName(days[0]) ? `${monthName(days[6])} ` : ""}
            {dateNum(days[6])}
          </span>
        </h1>
        {kids.size > 0 && <span className="text-sm text-accent font-semibold">Kids {kidRunText(days, kids)}</span>}
        <div className="ml-auto flex items-center gap-1.5">
          <LayoutSwitch layout={layout} onChange={chooseLayout} />
          <Link href={`/week?w=${prev}`} aria-label="Previous week" className="w-11 h-11 rounded-xl border border-line flex items-center justify-center">
            ‹
          </Link>
          {!isThisWeek && (
            <Link href="/week" className="h-11 px-3 rounded-xl border border-accent-line bg-accent-soft text-accent text-sm font-semibold flex items-center">
              This week
            </Link>
          )}
          <Link href={`/week?w=${next}`} aria-label="Next week" className="w-11 h-11 rounded-xl border border-line flex items-center justify-center">
            ›
          </Link>
          <button
            type="button"
            aria-label="Add an event"
            onClick={() => openNew(isThisWeek ? today : days[0], Math.min(20, new Date().getHours() + 1) * 60)}
            className="w-11 h-11 rounded-full border border-line flex items-center justify-center text-xl"
          >
            +
          </button>
        </div>
      </header>

      {outside && (
        <p role="note" className="text-sm text-sub">
          Ember keeps calendars from three months ago to a year ahead, so this week may be missing events. Google Calendar has them all.
        </p>
      )}
      <div className={layout === "lanes" ? "hidden sm:block" : undefined}>
        <InView open={Boolean(editing)}>{panel}</InView>
      </div>
      {lateDay && (
        <InView open>
          <LateDay key={lateDay} day={lateDay} thisWeek={isThisWeek} onClose={() => setLateDay(null)} />
        </InView>
      )}

      {/* Computer and tablet */}
      <div className="hidden sm:flex flex-1 min-h-0 gap-3">
        <div className="flex-1 min-w-0 flex flex-col">
          {layout === "grid" ? (
            <GridWeek days={days} today={today} agenda={agenda} kids={kids} habits={habits} editingId={selected?.id} onOpen={open} onEmpty={openNew} onMove={move} />
          ) : (
            <LanesWeek days={days} today={today} agenda={agenda} kids={kids} habits={habits} editingId={selected?.id} onOpen={open} onEmpty={openNew} onMove={move} />
          )}
        </div>
        <aside className="hidden min-[1280px]:flex w-[290px] shrink-0 flex-col gap-3 min-h-0">
          <WeekGoals thisWeek={isThisWeek} data={data} other={otherGoals ?? []} save={save} today={today} />
          <WeekReview monday={monday} thisWeek={isThisWeek} saved={otherReview ?? null} className="max-h-[60%] shrink-0" />
        </aside>
      </div>

      {/* Tablet and small laptops: goals under the week (wide screens have them at the side). */}
      <div className="hidden sm:max-[1279px]:block">
        <WeekGoals thisWeek={isThisWeek} data={data} other={otherGoals ?? []} save={save} today={today} phone />
        <WeekReview monday={monday} thisWeek={isThisWeek} saved={otherReview ?? null} />
      </div>

      {/* Phone */}
      <div className="sm:hidden flex flex-col gap-3 pb-4">
        {layout === "grid" ? (
          <PhoneGrid days={days} today={today} agenda={agenda} kids={kids} habits={habits} editingId={selected?.id} onOpen={open} onEmpty={openNew} onMove={move} />
        ) : (
          <PhoneList days={days} today={today} agenda={agenda} kids={kids} habits={habits} editingId={selected?.id} onOpen={open} onEmpty={openNew} onMove={move} panelDay={editDay} panel={<InView open={Boolean(editing)}>{panel}</InView>} />
        )}
        <WeekGoals thisWeek={isThisWeek} data={data} other={otherGoals ?? []} save={save} today={today} phone />
        <WeekReview monday={monday} thisWeek={isThisWeek} saved={otherReview ?? null} />
      </div>
    </main>
    </PickDay.Provider>
  );
}

/** Brings an opened editor into view, so it's never off screen after a tap lower down. */
function InView({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);
  return <div ref={ref} className="scroll-mt-4">{children}</div>;
}

function kidRunText(days: string[], kids: Set<string>) {
  const runs: string[] = [];
  let i = 0;
  while (i < 7) {
    if (!kids.has(days[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < 7 && kids.has(days[j + 1])) j++;
    runs.push(i === j ? DAY_NAME[i] : `${DAY_NAME[i]}–${DAY_NAME[j]}`);
    i = j + 1;
  }
  return runs.join(", ");
}

function LayoutSwitch({ layout, onChange }: { layout: WeekLayout; onChange: (l: WeekLayout) => void }) {
  const opt = (id: WeekLayout, label: string, icon: ReactNode) => (
    <button
      type="button"
      role="radio"
      aria-checked={layout === id}
      aria-label={label}
      title={label}
      onClick={() => onChange(id)}
      className={`h-9 w-11 rounded-lg flex items-center justify-center ${layout === id ? "bg-accent-soft text-accent" : "text-sub"}`}
    >
      {icon}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Week layout" className="flex p-0.5 rounded-xl border border-line h-11 items-center">
      {opt(
        "grid",
        "Time grid",
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3.5" y="4" width="17" height="16" rx="2" />
          <path d="M9.2 4v16M14.8 4v16M3.5 10h17" />
        </svg>,
      )}
      {opt(
        "lanes",
        "Day lanes",
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
          <path d="M8 4.5v3M13 10.5v3M10 16.5v3" strokeWidth="3" strokeLinecap="round" />
        </svg>,
      )}
    </div>
  );
}

/** Tapping an event or an empty time opens this, in place at the top of the week. */
function DetailPanel({
  editing,
  selected,
  note,
  google,
  onDone,
  onClose,
}: {
  editing: Editing;
  selected?: AgendaEvent;
  note: string | null;
  google: boolean;
  onDone: (note: string | null) => void;
  onClose: () => void;
}) {
  if (!editing) return note ? <p role="status" className="text-sm text-[var(--amber)]">{note}</p> : null;
  if (editing.kind === "new" && !google)
    return (
      <div className="card p-3 text-sm text-sub flex items-center gap-3">
        <span className="flex-1">
          To add your own events, connect Google in{" "}
          <Link href="/settings#calendars" className="text-accent font-semibold">
            Settings
          </Link>
          .
        </span>
        <button type="button" className="btn-quiet" onClick={onClose}>
          Close
        </button>
      </div>
    );
  if (editing.kind === "event" && selected && selected.source === "feed")
    return (
      <div className="card p-3 flex items-center gap-3" style={{ borderLeft: `3px solid ${FEED_COLORS[selected.color].hex}` }}>
        <div className="min-w-0 flex-1">
          <div className="font-semibold truncate">{selected.title}</div>
          <div className="text-xs text-sub truncate">
            {rangeLabel(selected)} · {selected.feedName}
            {selected.location ? ` · ${selected.location}` : ""} · read-only
          </div>
        </div>
        <LockIcon label="Read-only calendar event" />
        <button type="button" className="btn-quiet" onClick={onClose}>
          Close
        </button>
      </div>
    );
  return (
    <div className="max-w-xl">
      <EventEditor
        key={editing.kind === "event" ? editing.id : `${editing.day}${editing.start}`}
        day={editing.kind === "new" ? editing.day : (selected?.startDay ?? "")}
        event={selected}
        preset={editing.kind === "new" ? { start: editing.start, end: editing.end } : undefined}
        replace={() => undefined}
        onDone={onDone}
      />
    </div>
  );
}

/* ---------- Dragging your own events ---------- */

type Move = (e: AgendaEvent, to: { day: string; start: string; end: string }) => void;
type ViewProps = {
  days: string[];
  today: string;
  agenda: Agenda;
  kids: Set<string>;
  habits: DayData["week"];
  editingId?: string;
  onOpen: (e: AgendaEvent) => void;
  onEmpty: (day: string, minutes: number) => void;
  onMove: Move;
};

/** Touch screens: a page scroll is only blocked once a drag has started (after press and hold). */
let touchDragActive = false;
if (typeof document !== "undefined") {
  document.addEventListener(
    "touchmove",
    (ev) => {
      if (touchDragActive) ev.preventDefault();
    },
    { passive: false },
  );
}

/**
 * Press (and on a touch screen, hold) an event to drag it. Calls onDrop with how far it moved, or
 * onTap for a plain tap. While dragging, `offset` moves the block under the finger.
 */
function useDrag(enabled: boolean, onTap: () => void, onDrop: (dx: number, dy: number) => void) {
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const st = useRef<{ x: number; y: number; id: number; dragging: boolean; timer?: ReturnType<typeof setTimeout>; touch: boolean } | null>(null);

  const end = () => {
    if (st.current?.timer) clearTimeout(st.current.timer);
    st.current = null;
    touchDragActive = false;
    setOffset(null);
  };

  const handlers = {
    onPointerDown: (ev: React.PointerEvent) => {
      if (ev.button !== 0) return;
      const touch = ev.pointerType === "touch";
      st.current = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, dragging: false, touch };
      if (!enabled) return;
      if (!touch) (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
      if (touch) {
        const el = ev.currentTarget as Element;
        st.current.timer = setTimeout(() => {
          if (!st.current) return;
          st.current.dragging = true;
          touchDragActive = true;
          try {
            el.setPointerCapture(st.current.id);
          } catch {
            /* the finger may already be gone */
          }
          setOffset({ x: 0, y: 0 });
        }, 350);
      }
    },
    onPointerMove: (ev: React.PointerEvent) => {
      const s = st.current;
      if (!s || ev.pointerId !== s.id) return;
      const dx = ev.clientX - s.x;
      const dy = ev.clientY - s.y;
      if (!s.dragging) {
        if (Math.hypot(dx, dy) > 8) {
          if (s.touch || !enabled) return end(); // a touch that moves first is a scroll
          s.dragging = true;
        } else return;
      }
      setOffset({ x: dx, y: dy });
    },
    onPointerUp: (ev: React.PointerEvent) => {
      const s = st.current;
      if (!s || ev.pointerId !== s.id) return;
      if (s.dragging) onDrop(ev.clientX - s.x, ev.clientY - s.y);
      else onTap();
      end();
    },
    onPointerCancel: () => end(),
    onContextMenu: (ev: React.MouseEvent) => {
      if (st.current?.touch) ev.preventDefault(); // press and hold drags instead of opening the phone's menu
    },
  };
  return { offset, handlers };
}

function EventBlock({
  e,
  style,
  compact,
  editing,
  now,
  onOpen,
  onDrop,
  vertical,
  note,
}: {
  note?: string;
  e: AgendaEvent;
  style: CSSProperties;
  compact?: boolean;
  editing: boolean;
  now: number;
  onOpen: () => void;
  onDrop: (dx: number, dy: number) => void;
  vertical: boolean;
}) {
  const own = e.source === "life";
  const { offset, handlers } = useDrag(own && !isBanner(e), onOpen, onDrop);
  const over = Date.parse(e.endsAt) <= now;
  return (
    <div
      {...handlers}
      role="button"
      tabIndex={0}
      aria-label={`${e.title}, ${e.allDay ? "all day" : timeLabelFull(e.startsAt)}${!own ? ", read-only" : isBanner(e) ? "" : ", drag to move"}`}
      onKeyDown={(k) => (k.key === "Enter" || k.key === " ") && onOpen()}
      className={`absolute rounded-lg overflow-hidden select-none flex gap-1 ${vertical ? "flex-col px-1.5 py-1" : "flex-col justify-center px-2"} ${own ? "cursor-grab bg-inset border border-line" : "cursor-pointer bg-card border border-line"} ${offset ? "z-30 shadow-[0_12px_30px_rgba(0,0,0,.5)] scale-[1.03] cursor-grabbing" : ""} ${editing ? "ring-2 ring-[var(--accent)]" : ""} ${over && !offset ? "opacity-55" : ""}`}
      style={{
        ...style,
        ...(own ? {} : { borderLeft: `3px solid ${FEED_COLORS[e.color].hex}` }),
        transform: offset ? `translate(${offset.x}px, ${offset.y}px)` : undefined,
        transition: offset ? "none" : "transform .2s",
        touchAction: own ? "manipulation" : undefined,
      }}
    >
      <div className="flex items-start gap-1 min-w-0">
        <span className={`font-semibold truncate ${compact ? "text-[11px]" : "text-xs"}`}>
          {e.title}
          {note && <span className="font-normal text-sub">, {note}</span>}
        </span>
        {!own && <span className="ml-auto shrink-0 opacity-60 scale-75 -mt-0.5">{<LockIcon label="" />}</span>}
      </div>
      {!compact && !e.allDay && <span className="text-[10.5px] text-sub truncate">{timeLabelFull(e.startsAt)}</span>}
    </div>
  );
}

/** The size of an element, kept up to date. */
function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Tapping a past day's dot (within the last two weeks) opens that day's log in place. */
const PickDay = createContext<{ can: (day: string) => boolean; pick: (day: string) => void } | null>(null);

function HabitDot({ state, color, size = 12, day }: { state: "met" | "part" | "missed" | null; color: string; size?: number; day?: string }) {
  const picker = useContext(PickDay);
  const dot = <HabitDotShape state={state} color={color} size={size} />;
  if (!day || !picker?.can(day)) return dot;
  return (
    <button type="button" onClick={() => picker.pick(day)} aria-label={`Add a forgotten entry on ${day}`} className="p-1 -m-1 rounded-full hover:ring-1 hover:ring-accent-line">
      {dot}
    </button>
  );
}

function HabitDotShape({ state, color, size = 12 }: { state: "met" | "part" | "missed" | null; color: string; size?: number }) {
  const label = state === "met" ? "done" : state === "part" ? "partly done" : state === "missed" ? "missed" : "not yet";
  const style: CSSProperties =
    state === "met"
      ? { background: color }
      : state === "part"
        ? { background: color, opacity: 0.4 }
        : state === "missed"
          ? { background: "var(--track)" }
          : { border: "1.5px dashed var(--line)" };
  return <span role="img" aria-label={label} className="inline-block rounded-full shrink-0" style={{ width: size, height: size, ...style }} />;
}

function DayHead({ d, today, kids, small }: { d: string; today: string; kids: boolean; small?: boolean }) {
  const i = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
  return (
    <div className="flex flex-col items-center gap-0.5 py-1">
      <span className={`text-[11px] font-bold tracking-widest uppercase ${d === today ? "text-accent" : "text-sub"}`}>{DAY_NAME[i]}</span>
      <span className={`num font-bold ${small ? "text-lg" : "text-xl"} ${d === today ? "bg-accent text-[#1a0b06] rounded-lg px-2" : ""}`}>{dateNum(d)}</span>
      {kids && <span className="text-[9.5px] font-semibold uppercase tracking-wide text-accent border border-accent-line rounded-full px-1.5">Kids</span>}
    </div>
  );
}

/* ---------- A: the time grid (computer) ---------- */

function GridWeek({ days, today, agenda, kids, habits, editingId, onOpen, onEmpty, onMove }: ViewProps) {
  const now = useNow();
  const { from, to } = hourRange(agenda.events, days);
  const [bodyRef, size] = useSize<HTMLDivElement>();
  const LABEL = 84;
  const col = Math.max(1, (size.w - LABEL) / 7);
  const hourPx = Math.max(26, Math.min(64, size.h / (to - from) || 30));
  const bars = allDayBars(agenda.events, days);
  const barRows = Math.max(1, ...bars.map((b) => b.row + 1));
  const nowMin = (() => {
    const p = pieceOn({ allDay: false, startsAt: new Date(now).toISOString(), endsAt: new Date(now + 60_000).toISOString(), startDay: today, endDay: today } as AgendaEvent, today);
    return p?.start ?? 0;
  })();

  return (
    <section className="card flex-1 min-h-0 flex flex-col p-2.5 pb-2" aria-label="Week, time grid">
      <div className="flex" style={{ paddingLeft: LABEL }}>
        {days.map((d) => (
          <div key={d} className="flex-1" style={kids.has(d) ? { background: "rgba(255,106,61,.07)" } : undefined}>
            <DayHead d={d} today={today} kids={kids.has(d)} />
          </div>
        ))}
      </div>
      <div className="relative border-b border-line" style={{ height: barRows * 26 + 6, marginLeft: LABEL }}>
        <span className="absolute text-[10px] text-sub" style={{ left: -LABEL + 4, top: 7 }}>
          all day
        </span>
        {bars.map((b) => (
          <EventBlock
            key={b.e.id}
            e={b.e}
            compact
            vertical={false}
            editing={b.e.id === editingId}
            now={now}
            onOpen={() => onOpen(b.e)}
            onDrop={() => onOpen(b.e)}
            note={b.e.allDay ? undefined : b.e.startDay >= days[0] ? bannerLabel(b.e, b.e.startDay) : b.e.endDay <= days[6] ? bannerLabel(b.e, b.e.endDay) : undefined}
            style={{ left: `calc(${(b.x0 / 7) * 100}% + 2px)`, width: `max(24px, calc(${((b.x1 - b.x0) / 7) * 100}% - 4px))`, top: 3 + b.row * 26, height: 22 }}
          />
        ))}
      </div>
      <div ref={bodyRef} className="relative flex-1 min-h-0 overflow-y-auto mt-1">
        <div className="relative" style={{ height: (to - from) * hourPx }}>
          {Array.from({ length: to - from + 1 }, (_, k) => (
            <div key={k} className="absolute right-0 border-t border-line opacity-60" style={{ top: k * hourPx, left: LABEL }}>
              {(from + k) % 2 === 1 && k > 0 && k < to - from && (
                <span className="absolute text-[10.5px] text-sub" style={{ left: -32, top: -7 }}>
                  {(from + k) % 12 || 12}
                  {from + k < 12 ? "a" : "p"}
                </span>
              )}
            </div>
          ))}
          {days.map((d, i) => (
            <div
              key={d}
              className="absolute top-0 bottom-0 border-l border-line"
              style={{ left: `calc(${LABEL}px + (100% - ${LABEL}px) * ${i / 7})`, width: `calc((100% - ${LABEL}px) / 7)`, ...(kids.has(d) ? { background: "rgba(255,106,61,.07)" } : {}) }}
              onClick={(ev) => {
                if (ev.target !== ev.currentTarget) return;
                const y = ev.clientY - (ev.currentTarget as HTMLElement).getBoundingClientRect().top;
                onEmpty(d, from * 60 + (y / hourPx) * 60);
              }}
            >
              {d === today && nowMin >= from * 60 && nowMin <= to * 60 && (
                <div className="absolute left-0 right-0 border-t-2 border-accent pointer-events-none z-10" style={{ top: ((nowMin - from * 60) / 60) * hourPx }}>
                  <span className="absolute -left-1 -top-[5px] w-2 h-2 rounded-full bg-accent" />
                </div>
              )}
              {placeDay(agenda.events, d).map((p) => (
                <EventBlock
                  key={p.e.id + d}
                  e={p.e}
                  vertical
                  compact={(p.end - p.start) / 60 * hourPx < 34}
                  editing={p.e.id === editingId}
                  now={now}
                  onOpen={() => onOpen(p.e)}
                  onDrop={(dx, dy) => {
                    if (p.e.startDay !== p.e.endDay) return onOpen(p.e); // events across midnight move in Google Calendar
                    const dd = Math.max(-i, Math.min(6 - i, Math.round(dx / col)));
                    onMove(p.e, dropTarget(d, p.start, p.end, dd, (dy / hourPx) * 60));
                  }}
                  style={{
                    top: ((p.start - from * 60) / 60) * hourPx + 1,
                    height: Math.max(20, ((p.end - p.start) / 60) * hourPx - 2),
                    left: `calc(${(p.lane / p.lanes) * 100}% + 3px)`,
                    width: `calc(${100 / p.lanes}% - 6px)`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <HabitRows days={days} habits={habits} labelWidth={LABEL} />
    </section>
  );
}

function HabitRows({ days, habits, labelWidth }: { days: string[]; habits: DayData["week"]; labelWidth: number }) {
  if (!habits.length) return null;
  return (
    <div className="border-t border-line mt-2 pt-1.5" aria-label="Habits this week">
      {habits.map((r) => (
        <div key={r.key} className="flex items-center h-6">
          <span className="text-xs text-sub truncate" style={{ width: labelWidth }}>
            {weekLabel(r)}
          </span>
          {days.map((d, i) => (
            <span key={d} className="flex-1 flex justify-center">
              <HabitDot state={r.days[i]} color={weekColor(r.key)} size={12} day={d} />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- B: day lanes (computer) ---------- */

function LanesWeek({ days, today, agenda, kids, habits, editingId, onOpen, onEmpty, onMove }: ViewProps) {
  const now = useNow();
  const { from, to } = hourRange(agenda.events, days);
  const [laneRef, size] = useSize<HTMLDivElement>();
  const [listRef, listSize] = useSize<HTMLDivElement>();
  const px = size.w / (to - from) || 40;
  const rowH = listSize.h / 7 || 70;
  const dots = habits.length;
  return (
    <section className="flex-1 min-h-0 flex flex-col gap-1.5" aria-label="Week, day lanes">
      <div className="flex text-[10.5px] text-sub" style={{ paddingLeft: 112 }}>
        <div className="relative flex-1 h-3.5">
          {Array.from({ length: Math.floor((to - from) / 3) + 1 }, (_, k) => from + k * 3).map((h) => (
            <span key={h} className="absolute" style={{ left: (h - from) * px }}>
              {h % 12 || 12}
              {h < 12 ? "a" : "p"}
            </span>
          ))}
        </div>
        <div style={{ width: dots * 19 + 16 }} className="flex justify-end gap-[7px] pr-3">
          {habits.map((r) => (
            <span key={r.key} title={weekLabel(r)} className="w-3 text-center" style={{ color: weekColor(r.key) }}>
              ●
            </span>
          ))}
        </div>
      </div>
      <div ref={listRef} className="flex-1 min-h-0 flex flex-col gap-1.5">
        {days.map((d, i) => {
          const placed = placeDay(agenda.events, d);
          const allDay = agenda.events.filter((e) => isBanner(e) && e.startDay <= d && e.endDay >= d);
          return (
            <div
              key={d}
              className={`flex-1 min-h-0 flex items-stretch gap-2.5 rounded-2xl px-2.5 border ${d === today ? "border-accent-line" : "border-line"} bg-card`}
              style={kids.has(d) ? { background: "rgba(255,106,61,.08)" } : undefined}
            >
              <div className="w-[92px] shrink-0 flex flex-col justify-center">
                <span className={`text-[11px] font-bold tracking-widest uppercase ${d === today ? "text-accent" : "text-sub"}`}>{DAY_NAME[i]}</span>
                <span className="num text-lg font-bold leading-tight">
                  {monthName(d)} {dateNum(d)}
                </span>
                {kids.has(d) && <span className="text-[11px] text-accent">Kids with you</span>}
              </div>
              <div
                ref={i === 0 ? laneRef : undefined}
                className="relative flex-1 min-w-0"
                onClick={(ev) => {
                  if (ev.target !== ev.currentTarget) return;
                  const x = ev.clientX - (ev.currentTarget as HTMLElement).getBoundingClientRect().left;
                  onEmpty(d, from * 60 + (x / px) * 60);
                }}
              >
                {Array.from({ length: Math.floor((to - from) / 3) + 1 }, (_, k) => (
                  <div key={k} className="absolute top-0 bottom-0 border-l border-line opacity-50 pointer-events-none" style={{ left: k * 3 * px }} />
                ))}
                {d === today && (
                  <div className="absolute top-1 bottom-1 border-l-2 border-accent pointer-events-none z-10" style={{ left: ((pieceOn({ allDay: false, startsAt: new Date(now).toISOString(), endsAt: new Date(now + 60_000).toISOString(), startDay: d, endDay: d } as AgendaEvent, d)?.start ?? 0) / 60 - from) * px }} />
                )}
                {allDay.length > 0 && (
                  <div className="absolute left-1 top-0.5 flex gap-1 z-10">
                    {allDay.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => onOpen(e)}
                        className={`text-[9.5px] font-semibold uppercase tracking-wide rounded-full px-1.5 border ${e.id === editingId ? "ring-2 ring-[var(--accent)]" : ""}`}
                        style={{ borderColor: e.source === "feed" ? FEED_COLORS[e.color].hex : "var(--line)" }}
                      >
                        {e.title}
                        {!e.allDay && <span className="normal-case font-normal">, {bannerLabel(e, d)}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {placed.map((p) => {
                  const h = (rowH - 22) / p.lanes;
                  return (
                    <EventBlock
                      key={p.e.id + d}
                      e={p.e}
                      vertical={false}
                      compact={h < 30}
                      editing={p.e.id === editingId}
                      now={now}
                      onOpen={() => onOpen(p.e)}
                      onDrop={(dx, dy) => {
                        if (p.e.startDay !== p.e.endDay) return onOpen(p.e);
                        const dd = Math.max(-i, Math.min(6 - i, Math.round(dy / (rowH + 6))));
                        onMove(p.e, dropTarget(d, p.start, p.end, dd, (dx / px) * 60));
                      }}
                      style={{ left: ((p.start - from * 60) / 60) * px, width: Math.max(92, ((p.end - p.start) / 60) * px - 2), top: 16 + p.lane * h, height: h - 3 }}
                    />
                  );
                })}
              </div>
              <div className="shrink-0 flex items-center justify-end gap-[7px] pr-1" style={{ width: dots * 19 + 4 }} aria-label={`Habits on ${DAY_NAME[i]}`}>
                {habits.map((r) => (
                  <HabitDot key={r.key} state={r.days[i]} color={weekColor(r.key)} size={12} day={d} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- A on the phone: three days at a time ---------- */

function PhoneGrid({ days, today, agenda, kids, habits, editingId, onOpen, onEmpty, onMove }: ViewProps) {
  const now = useNow();
  const [startIdx, setStartIdx] = useState(() => Math.min(4, Math.max(0, days.indexOf(today))));
  const shown = days.slice(startIdx, startIdx + 3);
  const { from, to } = hourRange(agenda.events, shown);
  const hourPx = 36;
  const LABEL = 30;
  const [ref, size] = useSize<HTMLDivElement>();
  const col = (size.w - LABEL) / 3 || 100;
  const allDay = agenda.events.filter((e) => isBanner(e) && e.endDay >= shown[0] && e.startDay <= shown[2]);
  return (
    <>
      <div className="flex gap-1" role="tablist" aria-label="Days">
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={i >= startIdx && i < startIdx + 3}
            onClick={() => setStartIdx(Math.min(4, i))}
            className={`flex-1 min-h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 ${i >= startIdx && i < startIdx + 3 ? "bg-accent-soft border border-accent-line" : ""}`}
          >
            <span className={`text-[10px] font-bold ${d === today ? "text-accent" : "text-sub"}`}>{DAY_NAME[i][0]}</span>
            <span className="num font-bold">{dateNum(d)}</span>
            <span className={`w-1.5 h-1.5 rounded-full ${kids.has(d) ? "bg-accent" : "bg-transparent"}`} />
          </button>
        ))}
      </div>
      <section className="card p-2" aria-label="Three days, time grid">
        <div className="flex" style={{ paddingLeft: LABEL }}>
          {shown.map((d) => (
            <div key={d} className="flex-1" style={kids.has(d) ? { background: "rgba(255,106,61,.07)" } : undefined}>
              <DayHead d={d} today={today} kids={kids.has(d)} small />
            </div>
          ))}
        </div>
        {allDay.length > 0 && (
          <div className="flex flex-col gap-1 py-1" style={{ paddingLeft: LABEL }}>
            {allDay.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onOpen(e)}
                className={`text-left text-xs font-semibold rounded-lg px-2 py-1 border border-line ${e.id === editingId ? "ring-2 ring-[var(--accent)]" : ""}`}
                style={e.source === "feed" ? { borderLeft: `3px solid ${FEED_COLORS[e.color].hex}` } : undefined}
              >
                {e.title}
                {!e.allDay && <span className="font-normal text-sub">, {e.startDay >= shown[0] ? bannerLabel(e, e.startDay) : bannerLabel(e, e.endDay)}</span>}
              </button>
            ))}
          </div>
        )}
        <div ref={ref} className="relative" style={{ height: (to - from) * hourPx }}>
          {Array.from({ length: to - from + 1 }, (_, k) => (
            <div key={k} className="absolute right-0 border-t border-line opacity-60" style={{ top: k * hourPx, left: LABEL }}>
              {(from + k) % 2 === 1 && k > 0 && k < to - from && (
                <span className="absolute text-[10px] text-sub" style={{ left: -26, top: -7 }}>
                  {(from + k) % 12 || 12}
                  {from + k < 12 ? "a" : "p"}
                </span>
              )}
            </div>
          ))}
          {shown.map((d, i) => (
            <div
              key={d}
              className="absolute top-0 bottom-0 border-l border-line"
              style={{ left: `calc(${LABEL}px + (100% - ${LABEL}px) * ${i / 3})`, width: `calc((100% - ${LABEL}px) / 3)`, ...(kids.has(d) ? { background: "rgba(255,106,61,.07)" } : {}) }}
              onClick={(ev) => {
                if (ev.target !== ev.currentTarget) return;
                const y = ev.clientY - (ev.currentTarget as HTMLElement).getBoundingClientRect().top;
                onEmpty(d, from * 60 + (y / hourPx) * 60);
              }}
            >
              {placeDay(agenda.events, d).map((p) => (
                <EventBlock
                  key={p.e.id + d}
                  e={p.e}
                  vertical
                  compact
                  editing={p.e.id === editingId}
                  now={now}
                  onOpen={() => onOpen(p.e)}
                  onDrop={(dx, dy) => {
                    if (p.e.startDay !== p.e.endDay) return onOpen(p.e);
                    const di = days.indexOf(d);
                    const dd = Math.max(-di, Math.min(6 - di, Math.round(dx / col)));
                    onMove(p.e, dropTarget(d, p.start, p.end, dd, (dy / hourPx) * 60));
                  }}
                  style={{
                    top: ((p.start - from * 60) / 60) * hourPx + 1,
                    height: Math.max(22, ((p.end - p.start) / 60) * hourPx - 2),
                    left: `calc(${(p.lane / p.lanes) * 100}% + 2px)`,
                    width: `calc(${100 / p.lanes}% - 4px)`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </section>
      <section className="card p-3" aria-label="Habits this week">
        <div className="label text-sub mb-1">This week&apos;s habits</div>
        {habits.map((r) => (
          <div key={r.key} className="flex items-center min-h-8">
            <span className="flex-1 text-sm">{weekLabel(r)}</span>
            <span className="flex gap-1.5">
              {r.days.map((s, i) => (
                <HabitDot key={i} state={s} color={weekColor(r.key)} size={11} day={days[i]} />
              ))}
            </span>
          </div>
        ))}
        {!habits.length && <p className="text-sm text-sub">Nothing logged this week yet.</p>}
      </section>
      <p className="text-xs text-sub text-center">Press and hold one of your events to drag it.</p>
    </>
  );
}

/* ---------- B on the phone: a list of days ---------- */

function PhoneList({ days, today, agenda, kids, habits, editingId, onOpen, onEmpty, panelDay, panel }: ViewProps & { panelDay?: string; panel: ReactNode }) {
  const now = useNow();
  return (
    <>
      {days.map((d, i) => {
        const list = agenda.events
          .filter((e) => e.startDay <= d && e.endDay >= d)
          .sort((a, b) => Number(isBanner(b)) - Number(isBanner(a)) || a.startsAt.localeCompare(b.startsAt));
        return (
          <section
            key={d}
            className={`card p-3 flex flex-col gap-1.5 ${d === today ? "border-accent-line!" : ""}`}
            style={kids.has(d) ? { background: "rgba(255,106,61,.08)" } : undefined}
            aria-label={`${DAY_NAME[i]} ${dateNum(d)}`}
          >
            <div className="flex items-center gap-2">
              <span className="font-bold">
                {DAY_NAME[i]} {dateNum(d)}
              </span>
              {kids.has(d) && <span className="text-[10px] font-semibold uppercase text-accent border border-accent-line rounded-full px-1.5">Kids</span>}
              {d === today && <span className="text-[10px] font-semibold uppercase text-sub border border-line rounded-full px-1.5">Today</span>}
              <span className="ml-auto flex gap-1">
                {habits.map((r) => (
                  <HabitDot key={r.key} state={r.days[i]} color={weekColor(r.key)} size={10} day={d} />
                ))}
              </span>
              <button type="button" aria-label={`Add an event on ${DAY_NAME[i]}`} onClick={() => onEmpty(d, 9 * 60)} className="w-9 h-9 -my-1 rounded-full text-lg text-sub">
                +
              </button>
            </div>
            {d === panelDay && panel}
            {list.length === 0 && <p className="text-sm text-sub">Nothing on the calendar.</p>}
            {list.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onOpen(e)}
                className={`flex items-center gap-2.5 text-left min-h-11 rounded-xl px-2.5 border border-line ${e.source === "life" ? "bg-inset" : ""} ${e.id === editingId ? "ring-2 ring-[var(--accent)]" : ""} ${Date.parse(e.endsAt) <= now ? "opacity-55" : ""}`}
                style={e.source === "feed" ? { borderLeft: `3px solid ${FEED_COLORS[e.color].hex}` } : undefined}
              >
                <span className="num w-14 text-xs text-sub shrink-0 leading-tight">{isBanner(e) ? bannerLabel(e, d) : timeLabelFull(e.startsAt).replace(" ", "")}</span>
                <span className="flex-1 text-sm font-semibold truncate">{e.title}</span>
                {e.source === "feed" && <LockIcon label="Read-only calendar event" />}
              </button>
            ))}
          </section>
        );
      })}
    </>
  );
}

/** This week's (and this month's) goals, edited in place; another week's goals read-only. */
function WeekGoals({ thisWeek, data, other, save, today, phone }: { thisWeek: boolean; data: DayData; other: Goal[]; save: SaveFn; today: string; phone?: boolean }) {
  const habits = habitOptions(data);
  const week = thisWeek ? (data.goals ?? []).filter((g) => g.period === "week") : other;
  const month = thisWeek ? (data.goals ?? []).filter((g) => g.period === "month") : [];
  return (
    <section className={`card p-4 flex flex-col gap-3 [&>*]:shrink-0 ${phone ? "" : "flex-1 min-h-0 overflow-y-auto"}`} aria-label="Week goals">
      <h2 className="label text-sub">Week goals</h2>
      <GoalList goals={week} habits={habits} save={save} today={today} period="week" editable={thisWeek} empty={thisWeek ? "Three to five goals for the week, each with why you want it." : "No goals that week."} />
      {thisWeek && (
        <>
          <h2 className="label text-sub pt-2 border-t border-line">This month</h2>
          <GoalList goals={month} habits={habits} save={save} today={today} period="month" empty="None for this month." />
        </>
      )}
    </section>
  );
}

/**
 * The weekly review on Week: on this week (and on the week whose review is open) the card to write
 * it; on other weeks, that week's saved review, read only.
 */
function WeekReview({ monday, thisWeek, saved, className = "" }: { monday: string; thisWeek: boolean; saved: Review | null; className?: string }) {
  const { data } = useDay();
  const open = useOpenReview();
  if (thisWeek || open?.weekStart === monday) return <ReviewCard className={className} />;
  return (
    <section className={`card p-4 flex flex-col gap-2 min-h-0 overflow-y-auto ${className}`} aria-label="Weekly review">
      <h2 className="label text-sub">Weekly review · {reviewWeekLabel(monday)}</h2>
      {saved ? <SavedReview r={saved} areas={data.reviews?.areas ?? []} /> : <p className="text-xs text-sub">No review saved for that week.</p>}
    </section>
  );
}

/**
 * A past day's log, opened in place from Week's habit grid, so a forgotten entry can be added
 * (marked as added late). Only entries added late can be taken back; what was logged on the day stays.
 */
function LateDay({ day, thisWeek, onClose }: { day: string; thisWeek: boolean; onClose: () => void }) {
  const { save } = useDay();
  const router = useRouter();
  const [past, setPast] = useState<DayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    getPastDay(day)
      .then((r) => live && (r.ok ? setPast(r.past) : setError(r.error)))
      .catch(() => live && setError("That day didn't load. Check your connection and try again."));
    return () => {
      live = false;
    };
  }, [day]);
  // Each entry keeps its ID until it's saved, so trying again after a lost reply doesn't add it twice.
  const [pending] = useState(() => new Map<string, string>());
  const add = async (body: LateBody) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const k = JSON.stringify(body);
    const id = pending.get(k) ?? crypto.randomUUID();
    pending.set(k, id);
    await save(async () => {
      const r = await addLateEntry(day, body, id);
      if (r.ok || r.past) pending.delete(k);
      if (r.past) setPast(r.past);
      if (!r.ok) setError(r.error);
      return r.ok ? r : { ok: false, error: r.error, day: r.day };
    });
    if (!thisWeek) router.refresh();
    setBusy(false);
  };
  const title = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
  const row = (label: string, right: ReactNode, key: string) => (
    <div key={key} className="flex items-center gap-2 min-h-10">
      <span className="flex-1 text-sm min-w-0 truncate">{label}</span>
      {right}
    </div>
  );
  const stepper = (count: number, onMinus: () => void, onPlus: () => void, label: string) => (
    <span className="flex items-center gap-1.5">
      <button type="button" aria-label={`One fewer ${label}`} onClick={onMinus} disabled={busy || count === 0} className="w-9 h-9 rounded-full border border-line disabled:opacity-35">
        −
      </button>
      <span className="num w-8 text-center font-bold">{count}</span>
      <button type="button" aria-label={`One more ${label}`} onClick={onPlus} disabled={busy} className="w-9 h-9 rounded-full border border-accent-line bg-accent-soft text-accent">
        +
      </button>
    </span>
  );
  const tick = (on: boolean, onTap: () => void, label: string) => (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onTap} disabled={busy} className={`min-h-9 px-3 rounded-[10px] text-xs font-semibold border ${on ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}>
      {on ? "Done ✓" : "Add"}
    </button>
  );
  return (
    <section className="card p-4 flex flex-col gap-2 border-accent-line! max-w-xl" aria-label={`Add to ${title}`}>
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold flex-1">
          {title} <span className="text-sub font-normal">· added late</span>
        </h2>
        <button type="button" className="btn-quiet min-h-9! py-0!" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="text-xs text-sub">Add something you forgot. It&apos;s marked as added late; what you logged on the day stays.</p>
      {error && (
        <p role="alert" className="text-sm text-[var(--amber)]">
          {error}
        </p>
      )}
      {!past && !error && <p className="text-sm text-sub">Loading…</p>}
      {past && (
        <div className="flex flex-col divide-y divide-line">
          {past.water &&
            row(
              `${past.water.name} (${past.water.target} a day)`,
              stepper(past.water.count, () => add({ kind: "water", delta: -1 }), () => add({ kind: "water", delta: 1 }), "glass"),
              "water",
            )}
          {past.supplements.map((x) => row(x.name, tick(x.taken, () => add({ kind: "supplement", habitId: x.habitId, taken: !x.taken }), x.name), x.habitId))}
          {past.habits.map((h) =>
            h.kind === "count"
              ? row(
                  `${h.name}${h.unit ? ` (${h.unit})` : ""}`,
                  stepper(h.count, () => add({ kind: "habit", habitId: h.habitId, delta: -1 }), () => add({ kind: "habit", habitId: h.habitId, delta: 1 }), h.name),
                  h.habitId,
                )
              : row(h.name, tick(h.count > 0, () => add({ kind: "habitDone", habitId: h.habitId, done: h.count === 0 }), h.name), h.habitId),
          )}
          {past.mealPrep?.dueToday && row("Meal prep", tick(past.mealPrep.done, () => add({ kind: "habitDone", habitId: past.mealPrep!.habitId, done: !past.mealPrep!.done }), "Meal prep"), "prep")}
          {!past.needsUpdate &&
            MEALS.map((m) =>
              row(
                MEAL_LABEL[m],
                <span className="flex gap-1">
                  {(["home", "out", "skip"] as MealState[]).map((st) => {
                    const on = past.meals[m] === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={on}
                        disabled={busy}
                        onClick={() => add({ kind: "meal", meal: m, state: on ? null : st })}
                        className={`min-h-9 px-2.5 rounded-[10px] text-xs font-semibold border ${on ? (st === "home" ? "bg-green text-[#06210f] border-transparent" : st === "out" ? "bg-accent text-[#1a0b06] border-transparent" : "bg-track border-transparent") : "border-line"}`}
                      >
                        {st === "home" ? "Home" : st === "out" ? "Out" : "Skipped"}
                      </button>
                    );
                  })}
                </span>,
                m,
              ),
            )}
        </div>
      )}
    </section>
  );
}
