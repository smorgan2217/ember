/**
 * Sample content for the Today screen until each card is built. Generic on purpose:
 * nothing personal belongs in code. Every card that uses it shows a "Sample" tag.
 */
export const SAMPLE = {
  water: { logged: 4, target: 8 },
  top3: [
    { text: "Plan the week", done: true },
    { text: "Workout: experiment day 3", done: false },
    { text: "Call a friend", done: false },
  ],
  supplements: [
    { name: "Vitamin D", taken: true, when: "Morning" },
    { name: "Omega-3", taken: true, when: "Morning" },
    { name: "Magnesium", taken: false, when: "Evening" },
    { name: "Creatine", taken: false, when: "Any time" },
  ],
  plan: [
    { time: "6:30", title: "Morning lift", meta: "Experiment 3 · with a friend", kind: "own" },
    { time: "8:00", title: "Work block", meta: "Deep work", kind: "own" },
    { time: "12:00", title: "Meal-prep lunch", meta: "From Sunday batch", kind: "own" },
    { time: "3:00", title: "School pickup", meta: "From a subscribed feed", kind: "feed" },
    { time: "5:00", title: "Walk + podcast", meta: "Suggested by Claude", kind: "suggested" },
    { time: "5:30", title: "Exchange", meta: "From a subscribed feed", kind: "feed" },
  ] as const,
  experiment: {
    number: 3,
    day: 3,
    name: "Lift with a friend, music you actually love",
    why: "feel strong, not just \"should get fit\".",
    ratings: [7, 8],
  },
  fuel: {
    limit: 2,
    prep: "Prep Sun 2pm",
    week: [
      { day: "M", kind: "home" },
      { day: "T", kind: "home" },
      { day: "W", kind: "out" },
      { day: "T", kind: "home" },
      { day: "F", kind: "home" },
      { day: "S", kind: "none" },
      { day: "S", kind: "none" },
    ] as const,
  },
  gratitude: "A slow breakfast with no rush.",
  people: [
    { name: "A friend", meta: "Last talked 3 weeks ago", cta: "Text" },
    { name: "Family", meta: "Weekly call Sunday", cta: "Plan" },
  ],
  streaks: [
    { n: 12, label: "Water 8/8", short: "water days", meta: "days · best 15", color: "var(--water)" },
    { n: 3, label: "Workouts", short: "workouts", meta: "this week · goal 4", color: "var(--accent)" },
    { n: 21, label: "Gratitude", short: "gratitude", meta: "days logged", color: "var(--amber)" },
  ],
  // y = done, p = partly, n = not yet. Today is Friday (index 4).
  weekToday: 4,
  week: [
    { label: "Move", color: "accent", days: ["y", "p", "y", "p", "y", "n", "n"] },
    { label: "Water", color: "water", days: ["y", "y", "p", "y", "p", "n", "n"] },
    { label: "Fuel", color: "green", days: ["y", "y", "y", "p", "y", "n", "n"] },
    { label: "Grateful", color: "amber", days: ["y", "y", "y", "y", "y", "n", "n"] },
  ],
  chat: [
    { from: "claude", text: "Morning brief: pickup at 3:00, exchange at 5:30. Day 3 of the lifting experiment is booked for 6:30." },
    { from: "you", text: "Done. 8 out of 10 today." },
    { from: "claude", text: "Logged. Two 7+ days in a row. Want an easy 20-minute walk at 5:00 as well? I can add it." },
  ],
  quickReplies: ["Add the 5:00 walk", "+1 water", "Plan my weekend"],
};

/** The sample day for the layout preview, in the same shape as a real one. */
/** A sample experiment: running (day 5), at its review (day 7), or none running (the idea bank). */
export function sampleExperiment(day: string, mode: "run" | "review" | "none" = "run"): import("@/lib/experiments").ExperimentToday {
  const back = (n: number) => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const ideas = [
    { id: "00000000-0000-4000-8000-000000000101", title: "Pickup basketball", why: "play, not exercise", plan: "Tue and Thu at the rec center" },
    { id: "00000000-0000-4000-8000-000000000102", title: "Swim twice a week", why: "easy on the knees", plan: "30 minutes, lap lane" },
    { id: "00000000-0000-4000-8000-000000000103", title: "Kettlebell at home", why: "no drive to the gym", plan: "15 minutes before work" },
  ];
  if (mode === "none") return { running: null, ideas };
  const rated = mode === "review" ? [7, 6, 9, 8, null, 8, null] : [7, 6, 9, 8, null, null, null];
  const notes = ["cold but worth it", "", "best with a podcast", "", "", "", ""];
  return {
    running: {
      id: "00000000-0000-4000-8000-000000000100",
      title: "Morning rides",
      why: "feel strong for the ski trip",
      plan: "20 minutes, bike ready the night before",
      startDay: back(mode === "review" ? 6 : 4),
      sessions: rated.map((v, i) => (v === null ? null : { enjoyment: v, note: notes[i] })),
    },
    ideas,
  };
}

/** Sample finished experiments for the 2027 preview. */
export function sampleHistory(day: string): import("@/lib/experiments").PastExperiment[] {
  const back = (n: number) => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const s = (v: (number | null)[]) => v.map((x) => (x === null ? null : { enjoyment: x, note: "" }));
  return [
    { id: "s-h1", title: "Lift with a friend", why: "company makes it easy", plan: "", status: "kept", startDay: back(13), endDay: back(7), lesson: "I show up when someone is waiting for me", change: "", tweakOf: "Lift alone at lunch", sessions: s([8, null, 9, 8, null, 9, 8]) },
    { id: "s-h2", title: "Lift alone at lunch", why: "fit it into the day", plan: "", status: "tweaked", startDay: back(20), endDay: back(14), lesson: "fine, but easy to skip", change: "with a friend", tweakOf: null, sessions: s([6, 5, null, 6, null, null, 5]) },
    { id: "s-h3", title: "Evening runs", why: "clear my head", plan: "", status: "dropped", startDay: back(27), endDay: back(21), lesson: "too tired after work; mornings suit me better", change: "", tweakOf: null, sessions: s([4, null, 3, null, null, null, null]) },
  ];
}

/** Sample year for the 2027 preview: made-up day results and two saved reviews. */
export function sampleYear(day: string): import("@/lib/day-data/load").YearData {
  const at = (n: number) => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const summaries: import("@/lib/day-data/load").YearData["summaries"] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let n = 1; n <= 120; n++) {
    for (const key of ["water", "gratitude", "checkin", "meals"]) {
      const v = rnd();
      summaries.push({ day: at(n), key, met: v > 0.3, value: v > 0.15 ? 1 : 0 });
    }
  }
  summaries.sort((a, b) => a.day.localeCompare(b.day));
  const monday = (n: number) => {
    const d = new Date(`${at(n)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  return {
    from: at(7 * 52),
    to: at(1),
    summaries,
    names: {},
    reviews: [
      { weekStart: monday(7), wentWell: "water every day, two good lifts", hard: "late nights midweek", tryNext: "phone down by 9", ratings: { Body: 7, Fuel: 6, Mind: 8, People: 7, Gratitude: 8, Kids: 9 }, savedAt: at(1) },
      { weekStart: monday(14), wentWell: "meal prep on Sunday", hard: "skipped two workouts", tryNext: "lift with a friend", ratings: { Body: 5, Fuel: 8, Mind: 6, People: 6, Gratitude: 7, Kids: 8 }, savedAt: at(8) },
    ],
  };
}

/** Sample people for the Connection card (generic names). */
export function samplePeople(day: string): import("@/lib/people").PeopleToday {
  const back = (n: number) => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const p = (id: string, name: string, how: string, everyDays: number, last: number | null) => ({
    id: `00000000-0000-4000-8000-00000000020${id}`,
    name,
    how,
    everyDays,
    snoozedUntil: null,
    addedOn: back(200),
    lastContact: last === null ? null : back(last),
    before: last === null ? null : back(last),
    doneToday: false,
  });
  return { list: [p("1", "Mom", "call", 7, 8), p("2", "A friend", "text", 14, 11), p("3", "Grandpa", "call", 14, 5), p("4", "Old roommate", "coffee", 30, 18)], weekCount: 2 };
}

export function sampleDay(day: string, exp: "run" | "review" | "none" = "run", review = false): import("@/lib/day-data/types").DayData {
  const times = { Morning: "morning", Evening: "evening", "Any time": "any" } as const;
  return {
    day,
    water: { habitId: "sample-water", name: "Water", target: SAMPLE.water.target, count: SAMPLE.water.logged },
    supplements: SAMPLE.supplements.map((s) => ({
      habitId: `sample-${s.name}`,
      name: s.name,
      timeOfDay: times[s.when as keyof typeof times],
      taken: s.taken,
    })),
    top3: SAMPLE.top3.map((t, i) => ({ position: (i + 1) as 1 | 2 | 3, text: t.text, done: t.done })),
    gratitude: { target: 3, entries: [{ position: 1, text: SAMPLE.gratitude }] },
    checkins: [{ part: "morning", mood: 4, note: "" }],
    habits: [
      { habitId: "sample-read", name: "Read", kind: "count", direction: "at_least", target: 10, unit: "pages", area: "mind", timeOfDay: "evening", count: 4 },
      { habitId: "sample-phone", name: "Phone down by 9", kind: "yesno", direction: "at_least", target: 1, unit: null, area: "mind", timeOfDay: "evening", count: 0 },
    ],
    meals: { breakfast: "skip", lunch: "home", dinner: null },
    mealsWeek: { out: 3, limit: 4 },
    mealsDays: [
      { breakfast: "skip", lunch: "home", dinner: "home" },
      { breakfast: "skip", lunch: "out", dinner: "home" },
      { breakfast: "home", lunch: "home", dinner: "home" },
      { breakfast: "skip", lunch: "out", dinner: "out" },
      { breakfast: "skip", lunch: "home", dinner: null },
      null,
      null,
    ],
    mealPrep: { habitId: "sample-prep", name: "Meal prep", days: 64, dueToday: false, done: false },
    goalsOnToday: true,
    experiment: sampleExperiment(day, exp),
    people: samplePeople(day),
    workout: { habitId: "00000000-0000-4000-8000-000000000300", target: 3, doneToday: false, logged: false, week: 2, weeksInARow: 3 },
    reviews: { areas: ["Body", "Fuel", "Mind", "People", "Gratitude", "Kids"], thisWeek: null, lastWeek: null, ...(review ? { previewOpen: true } : {}) },
    goals: [
      { id: "sg1", title: "8 glasses, 6 days", why: "more energy in the afternoon", period: "week", periodStart: day, periodEnd: day, measure: "days", habitKey: "water", direction: "at_least", target: 6, done: false, value: 4, pct: 4 / 6, over: false, closed: false },
      { id: "sg2", title: "Read 40 pages", why: "think more, scroll less", period: "week", periodStart: day, periodEnd: day, measure: "total", habitKey: "h:sample-read", direction: "at_least", target: 40, done: false, value: 22, pct: 22 / 40, over: false, closed: false },
      { id: "sg3", title: "Book the race", why: "something to train for", period: "month", periodStart: day, periodEnd: day, measure: "yesno", habitKey: null, direction: "at_least", target: 1, done: false, value: 0, pct: 0, over: false, closed: false },
      { id: "sg4", title: "Run a 10K", why: "feel strong at 40", period: "year", periodStart: day, periodEnd: day, measure: "yesno", habitKey: null, direction: "at_least", target: 1, done: false, value: 0, pct: 0, over: false, closed: false },
    ],
    carryOver: ["Book the dentist"],
    streaks: [
      { key: "water", current: 12, best: 15 },
      { key: "checkin", current: 5, best: 9 },
      { key: "gratitude", current: 21, best: 21 },
    ],
    week: (
      [
        ["water", ["met", "met", "part", "met", "part", null, null]],
        ["supplements", ["met", "part", "met", "met", "met", null, null]],
        ["gratitude", ["met", "met", "met", "met", "met", null, null]],
        ["checkin", ["met", "missed", "met", "met", "met", null, null]],
        ["meals", ["met", "part", "met", "missed", null, null, null]],
      ] as const
    ).map(([key, days]) => ({ key, ...(key === "meals" ? { label: "Meals" } : {}), days: [...days] })),
    weekToday: 4,
  };
}
