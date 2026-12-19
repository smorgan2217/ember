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
    { name: "Vitamin D", taken: true },
    { name: "Omega-3", taken: true },
    { name: "Magnesium", taken: false },
    { name: "Creatine", taken: false },
  ],
  plan: [
    { time: "6:30", title: "Morning lift", meta: "Experiment 3 · with a friend", kind: "own" },
    { time: "8:00", title: "Work block", meta: "Deep work", kind: "own" },
    { time: "12:00", title: "Meal-prep lunch", meta: "From Sunday batch", kind: "own" },
    { time: "3:00", title: "School pickup", meta: "From a subscribed feed", kind: "feed" },
    { time: "5:00", title: "Walk + podcast", meta: "Suggested by Claude", kind: "suggested" },
    { time: "5:30", title: "Exchange", meta: "From a subscribed feed", kind: "feed" },
    { time: "8:30", title: "Phone down, read", meta: "Habit", kind: "own" },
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
    { n: 12, label: "Water 8/8", meta: "days · best 15", color: "var(--water)" },
    { n: 3, label: "Workouts", meta: "this week · goal 4", color: "var(--accent)" },
    { n: 21, label: "Gratitude", meta: "days logged", color: "var(--amber)" },
  ],
  chat: [
    { from: "claude", text: "Morning brief: pickup at 3:00, exchange at 5:30. Day 3 of the lifting experiment is booked for 6:30." },
    { from: "you", text: "Done. 8 out of 10 today." },
    { from: "claude", text: "Logged. Two 7+ days in a row. Want an easy 20-minute walk at 5:00 as well? I can add it." },
  ],
  quickReplies: ["Add the 5:00 walk", "+1 water", "Plan my weekend"],
};
