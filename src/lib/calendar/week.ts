import { addDays, weekOf } from "@/lib/day-data/build";
import { isBanner, type AgendaEvent } from "./types";

/** The seven days (Monday first) of the week a day is in. */
export function weekDays(day: string): string[] {
  const { monday } = weekOf(day);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Minutes since midnight, Mountain Time, of a moment. */
export function denverMinutes(iso: string): number {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Denver", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const [h, m] = p.split(":").map(Number);
  return h * 60 + m;
}

/** "HH:MM" from minutes since midnight. */
export const hhmmOf = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** The hours a week's grid shows: 7 am to 9 pm, stretched to fit anything earlier or later. */
export function hourRange(events: AgendaEvent[], days: string[]): { from: number; to: number } {
  let from = 7;
  let to = 21;
  for (const e of events) {
    if (isBanner(e)) continue;
    for (const d of days) {
      const piece = pieceOn(e, d);
      if (!piece) continue;
      from = Math.min(from, Math.floor(piece.start / 60));
      to = Math.max(to, Math.ceil(piece.end / 60));
    }
  }
  return { from: Math.max(0, from), to: Math.min(24, Math.max(to, from + 4)) };
}

/**
 * The part of a timed event that falls on a given day, in minutes since that day's midnight (an
 * overnight event is split). Day-long events go along the top instead (`allDayBars`).
 */
export function pieceOn(e: AgendaEvent, day: string): { start: number; end: number } | null {
  if (isBanner(e) || e.startDay > day || e.endDay < day) return null;
  const start = e.startDay === day ? denverMinutes(e.startsAt) : 0;
  const end = e.endDay === day ? denverMinutes(e.endsAt) || 24 * 60 : 24 * 60;
  return { start, end: Math.max(end, start + 15) };
}

export type Placed = { e: AgendaEvent; start: number; end: number; lane: number; lanes: number };

/**
 * A day's timed events, each with its minutes and a lane, so overlapping events sit side by side
 * (lanes is how many share the width in that cluster).
 */
export function placeDay(events: AgendaEvent[], day: string): Placed[] {
  const pieces = events
    .map((e) => ({ e, p: pieceOn(e, day) }))
    .filter((x): x is { e: AgendaEvent; p: { start: number; end: number } } => x.p !== null)
    .sort((a, b) => a.p.start - b.p.start || b.p.end - a.p.end);
  const out: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -1;
  const close = () => {
    const n = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) c.lanes = n;
    out.push(...cluster);
    cluster = [];
  };
  for (const { e, p } of pieces) {
    if (p.start >= clusterEnd && cluster.length) close();
    const used = new Set(cluster.filter((c) => c.end > p.start).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({ e, start: p.start, end: p.end, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, p.end);
  }
  if (cluster.length) close();
  return out;
}

/**
 * All-day and day-long events touching the week, for the row along the top. `x0` and `x1` are
 * where the bar starts and ends in columns (0 to 7): an all-day event fills whole days; a timed one
 * starts and ends at its time within the day (5 pm is about two thirds across), so one stretch
 * ending at 4 pm and the next starting at 4 pm meet end to end on the same row.
 */
export function allDayBars(events: AgendaEvent[], days: string[]): { e: AgendaEvent; from: number; to: number; x0: number; x1: number; row: number }[] {
  const col = (day: string, fallback: number) => (days.indexOf(day) === -1 ? fallback : days.indexOf(day));
  const bars = events
    .filter((e) => isBanner(e) && e.endDay >= days[0] && e.startDay <= days[6])
    .map((e) => {
      const from = e.startDay < days[0] ? 0 : col(e.startDay, 0);
      const to = e.endDay > days[6] ? 6 : col(e.endDay, 6);
      let x0 = from;
      let x1 = to + 1;
      if (!e.allDay) {
        if (e.startDay >= days[0]) x0 = from + denverMinutes(e.startsAt) / 1440;
        if (e.endDay <= days[6]) x1 = to + (denverMinutes(e.endsAt) || 1440) / 1440;
      }
      return { e, from, to, x0, x1: Math.max(x1, x0 + 0.12), row: 0 };
    })
    .sort((a, b) => a.x0 - b.x0 || b.x1 - b.x0 - (a.x1 - a.x0));
  const rows: number[] = []; // where the last bar in each row ends
  for (const b of bars) {
    let r = rows.findIndex((end) => end <= b.x0 + 0.001); // touching is fine
    if (r === -1) {
      r = rows.length;
      rows.push(0);
    }
    rows[r] = b.x1;
    b.row = r;
  }
  return bars;
}

/** Days covered by an event from a calendar marked "counts as kids' days". */
export function kidsDays(events: AgendaEvent[], days: string[]): Set<string> {
  const out = new Set<string>();
  for (const e of events) if (e.source === "feed" && e.kidsDays) for (const d of days) if (e.startDay <= d && e.endDay >= d) out.add(d);
  return out;
}

/**
 * Where a dragged event lands: its day moved by `dayDelta` and its start by `minDelta`, snapped
 * to 15 minutes and kept within the day, keeping its length.
 */
export function dropTarget(day: string, start: number, end: number, dayDelta: number, minDelta: number): { day: string; start: string; end: string } {
  const length = end - start;
  const latest = Math.floor((24 * 60 - length) / 15) * 15; // the last 15-minute mark it still fits after
  const s = Math.max(0, Math.min(latest, Math.round((start + minDelta) / 15) * 15));
  const e = Math.min(24 * 60 - 1, s + length); // ends by 11:59 pm at the latest
  return { day: addDays(day, dayDelta), start: hhmmOf(s), end: hhmmOf(e) };
}

/** "Fri–Sun", "Sat", or "Mon, Wed–Thu" for a set of days in one week. */
export function dayRuns(days: string[], set: Set<string>): string {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const runs: string[] = [];
  let i = 0;
  while (i < 7) {
    if (!set.has(days[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < 7 && set.has(days[j + 1])) j++;
    runs.push(i === j ? names[i] : `${names[i]}–${names[j]}`);
    i = j + 1;
  }
  return runs.join(", ");
}
