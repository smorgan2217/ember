"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { refreshCalendar } from "@/app/(app)/calendar-actions";
import { eventsOn, FEED_COLORS, REFRESH_MS, timeLabel, timeLabelFull, type Agenda, type AgendaEvent } from "@/lib/calendar/types";
import { Card, CardHead, LockIcon } from "./parts";
import { SAMPLE } from "./sample";
import { useDay } from "./day-state";

/**
 * Today's calendar (Sprint 2.1): feed events on Today's plan and Next up. Shown at once from what
 * Ember last stored, then the feeds are read again when Today opens, every 15 minutes, and on
 * returning to the window (each feed at most every 15 minutes).
 */

const Ctx = createContext<{ agenda: Agenda | null; now: number } | null>(null);

export function AgendaProvider({ initial, children }: { initial?: Agenda; children: ReactNode }) {
  const { data, sample } = useDay();
  const [agenda, setAgenda] = useState<Agenda | null>(initial ?? null);
  const [now, setNow] = useState(() => Date.now());
  const last = useRef(0);

  const refresh = useCallback(async () => {
    if (sample || !initial) return;
    if (Date.now() - last.current < 60_000) return; // at most once a minute from this window
    last.current = Date.now();
    try {
      setAgenda(await refreshCalendar());
    } catch {
      /* offline: keep what's shown */
    }
  }, [sample, initial]);

  // On opening, on a new day, every 15 minutes, and on coming back to the window.
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, data.day]);

  return <Ctx.Provider value={{ agenda, now }}>{children}</Ctx.Provider>;
}

function useAgenda() {
  const v = useContext(Ctx);
  const { data } = useDay();
  if (!v?.agenda) return null;
  return { ...v.agenda, events: eventsOn(v.agenda.events, data.day), now: v.now };
}

const isOver = (e: AgendaEvent, now: number) => !e.allDay && Date.parse(e.endsAt) <= now;
const isNow = (e: AgendaEvent, now: number) => !e.allDay && Date.parse(e.startsAt) <= now && Date.parse(e.endsAt) > now;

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

export function PlanCard() {
  const a = useAgenda();
  if (!a) return <SamplePlan />;
  return (
    <Card label="Today's plan" className="gap-1.5! min-h-0">
      <CardHead title="Today's plan" right="Lock = feed" sample={false} />
      {a.failing > 0 && a.feedCount > 0 && <NoCalendars failing={a.failing} />}
      {a.feedCount === 0 || a.loadFailed ? (
        <NoCalendars loadFailed={a.loadFailed} paused={a.pausedCount} />
      ) : a.events.length === 0 ? (
        <p className="text-sm text-sub">Nothing on the calendar today.</p>
      ) : (
        <ul className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto">
          {a.events.map((e) => (
            <li key={e.id} className={`flex gap-2.5 items-stretch min-h-[44px] max-h-[72px] flex-1 shrink-0 ${isOver(e, a.now) ? "opacity-55" : ""}`}>
              <div className="num w-10 shrink-0 text-[13px] text-sub self-center leading-tight">{e.allDay ? <span className="text-[11px]">All day</span> : timeLabel(e.startsAt)}</div>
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
                {e.source === "feed" && <LockIcon label={`From ${e.feedName}, read-only`} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function NextUpCard() {
  const a = useAgenda();
  if (!a) return <SampleNextUp />;
  const coming = a.events.filter((e) => !e.allDay && Date.parse(e.endsAt) > a.now).slice(0, 2);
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
