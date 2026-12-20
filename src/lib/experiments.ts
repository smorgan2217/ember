/**
 * Workout experiments (SPEC, Workout experiments): an idea bank of up to 15, one 7-day experiment
 * running at a time, a 1–10 enjoyment rating a day, and the day 7 review (keep, tweak or drop).
 */

export const IDEA_LIMIT = 15;
export const RUN_DAYS = 7;

export type ExperimentStatus = "idea" | "running" | "kept" | "tweaked" | "dropped";

export type ExperimentRow = {
  id: string;
  title: string;
  why: string;
  plan: string;
  status: ExperimentStatus;
  start_day: string | null;
  end_day: string | null;
  lesson: string;
  change: string;
  parent_id: string | null;
  kept_habit_id?: string | null;
  created_at?: string;
};

export type SessionRow = { experiment_id: string; day: string; enjoyment: number; note: string; logged_at: string; undone_at: string | null };

export type Session = { enjoyment: number; note: string };

export type Idea = { id: string; title: string; why: string; plan: string };

/** The running experiment as Today shows it. Day 1 is its start day; sessions are indexed by day (0–6). */
export type Running = Idea & {
  startDay: string;
  sessions: (Session | null)[];
  /** If this run is a tweak: the experiment it tweaks, and the one change. */
  tweakOf?: { title: string; change: string };
};

export type ExperimentToday = { running: Running | null; ideas: Idea[] };

/** A finished experiment for the 2027 screen. */
export type PastExperiment = Idea & {
  status: "kept" | "tweaked" | "dropped";
  startDay: string;
  endDay: string;
  lesson: string;
  change: string;
  tweakOf: string | null;
  sessions: (Session | null)[];
};

export const OUTCOME_LABEL: Record<PastExperiment["status"], string> = { kept: "Kept", tweaked: "Tweaked", dropped: "Dropped" };

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
/** Days from `from` to `to` (0 on the same day). */
export const daysBetween = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86_400_000);

/** Which day of the run `day` is: 1 to 7 while running, more once it's past its 7 days. */
export function dayNumber(startDay: string, day: string): number {
  return daysBetween(startDay, day) + 1;
}

/** The review opens in the card from day 7 on. */
export const reviewDue = (r: Pick<Running, "startDay">, day: string) => dayNumber(r.startDay, day) >= RUN_DAYS;
/** Sessions can be logged on the run's 7 days. */
export const canLog = (r: Pick<Running, "startDay">, day: string) => {
  const n = dayNumber(r.startDay, day);
  return n >= 1 && n <= RUN_DAYS;
};

/** Each day's rating: the newest one not undone on that day. */
export function sessionsByDay(startDay: string, rows: SessionRow[]): (Session | null)[] {
  const out: (Session | null)[] = Array.from({ length: RUN_DAYS }, () => null);
  const at: (string | null)[] = Array.from({ length: RUN_DAYS }, () => null);
  for (const r of rows) {
    if (r.undone_at) continue;
    const i = daysBetween(startDay, r.day);
    if (i < 0 || i >= RUN_DAYS) continue;
    if (at[i] === null || r.logged_at > at[i]!) {
      at[i] = r.logged_at;
      out[i] = { enjoyment: Number(r.enjoyment), note: r.note ?? "" };
    }
  }
  return out;
}

/** Sessions done, average and best enjoyment, and the notes, for the review and history. */
export function stats(sessions: (Session | null)[]) {
  const done = sessions.filter((s): s is Session => s !== null);
  const sum = done.reduce((a, s) => a + s.enjoyment, 0);
  return {
    count: done.length,
    average: done.length ? Math.round((sum / done.length) * 10) / 10 : null,
    best: done.length ? Math.max(...done.map((s) => s.enjoyment)) : null,
    notes: done.map((s) => s.note).filter(Boolean),
  };
}

/** Weekdays (bitmask, Monday = 1) that had a session, to suggest the days of a kept habit. */
export function sessionWeekdays(startDay: string, sessions: (Session | null)[]): number {
  let mask = 0;
  sessions.forEach((s, i) => {
    if (!s) return;
    const d = new Date(ms(startDay) + i * 86_400_000);
    mask |= 1 << ((d.getUTCDay() + 6) % 7);
  });
  return mask || 127;
}

const idea = (r: ExperimentRow): Idea => ({ id: r.id, title: r.title, why: r.why ?? "", plan: r.plan ?? "" });

/** Today's experiment and idea bank from the rows (ideas newest last, as added). */
export function buildExperimentToday(rows: ExperimentRow[], sessions: SessionRow[], parents: ExperimentRow[] = []): ExperimentToday {
  const run = rows.find((r) => r.status === "running" && r.start_day);
  const parent = run?.parent_id ? parents.find((p) => p.id === run.parent_id) : undefined;
  return {
    running: run
      ? {
          ...idea(run),
          startDay: run.start_day!,
          sessions: sessionsByDay(
            run.start_day!,
            sessions.filter((s) => s.experiment_id === run.id),
          ),
          ...(parent ? { tweakOf: { title: parent.title, change: parent.change } } : {}),
        }
      : null,
    ideas: rows.filter((r) => r.status === "idea").map(idea),
  };
}

/** Finished experiments, newest first, with their ratings. */
export function buildHistory(rows: ExperimentRow[], sessions: SessionRow[]): PastExperiment[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  return rows
    .filter((r): r is ExperimentRow & { status: PastExperiment["status"] } => r.status === "kept" || r.status === "tweaked" || r.status === "dropped")
    .filter((r) => r.start_day && r.end_day)
    .sort((a, b) => (b.end_day! > a.end_day! ? 1 : b.end_day! < a.end_day! ? -1 : (b.created_at ?? "").localeCompare(a.created_at ?? "")))
    .map((r) => ({
      ...idea(r),
      status: r.status,
      startDay: r.start_day!,
      endDay: r.end_day!,
      lesson: r.lesson ?? "",
      change: r.change ?? "",
      tweakOf: r.parent_id ? (byId.get(r.parent_id)?.title ?? null) : null,
      sessions: sessionsByDay(
        r.start_day!,
        sessions.filter((s) => s.experiment_id === r.id && s.day <= r.end_day!),
      ),
    }));
}

/** What a session tap does on screen: today's rating set or cleared. */
export function applySession(e: ExperimentToday | undefined, day: string, experimentId: string, enjoyment: number | null, note: string): ExperimentToday | undefined {
  if (!e?.running || e.running.id !== experimentId || !canLog(e.running, day)) return e;
  const i = dayNumber(e.running.startDay, day) - 1;
  const sessions = e.running.sessions.map((s, j) => (j === i ? (enjoyment === null ? null : { enjoyment, note }) : s));
  return { ...e, running: { ...e.running, sessions } };
}
