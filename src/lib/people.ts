/**
 * Reach-outs (SPEC, Connection card): people to stay in touch with, how and how often. A person is
 * due once their gap since the last contact reaches their chosen frequency; Done resets the clock.
 */

export type PersonRow = { id: string; name: string; how: string; every_days: number; snoozed_until: string | null; sort: number; added_on: string };
export type ReachRow = { person_id: string; day: string; logged_at: string; undone_at: string | null };

export type Person = {
  id: string;
  name: string;
  how: string;
  everyDays: number;
  snoozedUntil: string | null;
  addedOn: string;
  /** The last day they were reached (today included), or null if never. */
  lastContact: string | null;
  /** The last contact before today, so undoing today's shows the right gap again. */
  before: string | null;
  doneToday: boolean;
};

export type PeopleToday = { list: Person[]; weekCount: number };

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const days = (from: string, to: string) => Math.round((ms(to) - ms(from)) / 86_400_000);
export function addDaysTo(day: string, n: number): string {
  const d = new Date(ms(day));
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** When they're next due: the last contact plus the gap; someone never reached is due from the day they were added. */
export function dueOn(p: Pick<Person, "lastContact" | "everyDays" | "addedOn">): string {
  return p.lastContact ? addDaysTo(p.lastContact, p.everyDays) : p.addedOn;
}

export const isSnoozed = (p: Pick<Person, "snoozedUntil">, today: string) => Boolean(p.snoozedUntil && p.snoozedUntil >= today);
export const isDue = (p: Person, today: string) => !p.doneToday && !isSnoozed(p, today) && dueOn(p) <= today;

/** How often, in words: "every day", "every week", "every 2 weeks", "every month", "every 10 days". */
export function everyText(n: number): string {
  if (n === 1) return "every day";
  if (n === 7) return "every week";
  if (n % 7 === 0 && n <= 56) return `every ${n / 7} weeks`;
  if (n === 30 || n === 31) return "every month";
  if (n === 90) return "every 3 months";
  return `every ${n} days`;
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The line under a name: when they're due, or that they were reached today. */
export function dueText(p: Person, today: string): string {
  if (p.doneToday) return "reached today";
  if (isSnoozed(p, today)) return `snoozed to ${WEEKDAY[new Date(ms(p.snoozedUntil!)).getUTCDay()]}`;
  const d = days(today, dueOn(p));
  if (d === 0 || (!p.lastContact && d < 0)) return "due today";
  if (d < 0) return `${-d} ${d === -1 ? "day" : "days"} late`;
  if (d === 1) return "due tomorrow";
  if (d < 7) return `due ${WEEKDAY[new Date(ms(dueOn(p))).getUTCDay()]}`;
  return `in ${d} days`;
}

/** How long since the last contact, in words. */
export function sinceText(p: Person, today: string): string {
  if (!p.lastContact) return "not reached yet";
  const d = days(p.lastContact, today);
  if (d === 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}

/** People in order: due first (latest first), then by when they're next due; ties by sort and name. */
export function sortPeople(list: Person[], today: string): Person[] {
  const key = (p: Person) => (p.doneToday ? addDaysTo(today, p.everyDays) : isSnoozed(p, today) ? addDaysTo(p.snoozedUntil!, 1) : dueOn(p));
  return [...list].sort((a, b) => key(a).localeCompare(key(b)) || a.name.localeCompare(b.name));
}

/** Builds the list from rows: each person's last contact is their newest reach-out not undone. */
export function buildPeople(rows: PersonRow[], reaches: ReachRow[], today: string, monday: string): PeopleToday {
  const live = reaches.filter((r) => !r.undone_at);
  const list = rows.map((r) => {
    const mine = live.filter((x) => x.person_id === r.id);
    const last = mine.reduce<string | null>((a, x) => (a === null || x.day > a ? x.day : a), null);
    const before = mine.filter((x) => x.day < today).reduce<string | null>((a, x) => (a === null || x.day > a ? x.day : a), null);
    return {
      id: r.id,
      name: r.name,
      how: r.how ?? "",
      everyDays: Number(r.every_days),
      snoozedUntil: r.snoozed_until,
      addedOn: r.added_on,
      lastContact: last,
      before,
      doneToday: mine.some((x) => x.day === today),
    };
  });
  const weekCount = live.filter((r) => r.day >= monday && r.day <= today && rows.some((p) => p.id === r.person_id)).length;
  return { list: sortPeople(list, today), weekCount };
}

/** What a Done tap does on screen. */
export function applyReach(p: PeopleToday | undefined, today: string, personId: string, done: boolean): PeopleToday | undefined {
  const person = p?.list.find((x) => x.id === personId);
  if (!p || !person || person.doneToday === done) return p;
  const list = p.list.map((x) => (x.id === personId ? { ...x, doneToday: done, lastContact: done ? today : x.before } : x));
  return { list: sortPeople(list, today), weekCount: Math.max(0, p.weekCount + (done ? 1 : -1)) };
}
