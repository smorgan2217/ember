import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyDay } from "@/lib/day-data/build";
import { applyTap, isValidTap, newTapId, type Tap } from "@/lib/day-data/taps";
import type { DayData } from "@/lib/day-data/types";
import { INSTRUCTIONS, instructionsFor } from "./instructions";
import { costCents, findByName, isToolName, partOf, planLog, planTopThree, quickReplies, snapshot, TOOL_NAMES, TOOLS } from "./tools";

const day = "2027-01-15";
const base = (): DayData => ({
  ...emptyDay(day),
  water: { habitId: "w", name: "Water", target: 8, count: 3 },
  supplements: [
    { habitId: "d", name: "Vitamin D", timeOfDay: "morning", taken: false },
    { habitId: "m", name: "Magnesium", timeOfDay: "evening", taken: true },
  ],
  top3: [
    { position: 1, text: "Taxes", done: false },
    { position: 2, text: "Gym", done: true },
    { position: 3, text: "", done: false },
  ],
});
const ok = (p: ReturnType<typeof planLog>) => {
  if ("error" in p) throw new Error(p.error);
  return p;
};
const asTaps = (bodies: object[]) => bodies.map((b) => ({ id: newTapId(), day, at: Date.now(), ...b }) as Tap);

describe("Claude's instructions", () => {
  it("match docs/AGENT.md word for word", () => {
    const doc = readFileSync("docs/AGENT.md", "utf8");
    for (const para of INSTRUCTIONS.split("\n\n")) expect(doc).toContain(para);
  });
  it("put in the first name, or a plain fallback", () => {
    expect(instructionsFor("Ada")).toContain("Ada's habits");
    expect(instructionsFor("  ")).not.toContain("{first_name}");
  });
});

describe("the tool list", () => {
  it("has a definition for every name and nothing else", () => {
    expect(TOOLS.map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    expect(isToolName("log_habit")).toBe(true);
    expect(isToolName("delete_history")).toBe(false);
  });
  it("has no tool for feed events, targets, settings or deleting history", () => {
    expect(TOOL_NAMES.some((n) => /target|setting|delete|feed/.test(n))).toBe(false);
  });
});

describe("planning a log", () => {
  it("water: taps, the undo and the receipt; every tap is valid", () => {
    const p = ok(planLog(base(), { kind: "water", glasses: 2 }, 9));
    expect(p.taps).toHaveLength(2);
    expect(p.summary).toBe("Logged 2 glasses of water (5 of 8)");
    for (const t of asTaps([...p.taps, ...(p.undo ?? [])])) expect(isValidTap(t)).toBe(true);
    const after = p.taps.reduce((d, t) => applyTap(d, t), base());
    expect(p.undo!.reduce((d, t) => applyTap(d, t), after).water?.count).toBe(3);
  });
  it("refuses an odd amount", () => {
    expect("error" in planLog(base(), { kind: "water", glasses: 0 }, 9)).toBe(true);
    expect("error" in planLog(base(), { kind: "water", glasses: 2.5 }, 9)).toBe(true);
    expect("error" in planLog(base(), { kind: "water", glasses: "3" }, 9)).toBe(true);
  });
  it("supplements by name; already taken and unknown names are refused", () => {
    expect(ok(planLog(base(), { kind: "supplement", name: "vitamin d" }, 9)).taps).toEqual([{ kind: "supplement", habitId: "d", taken: true }]);
    expect("error" in planLog(base(), { kind: "supplement", name: "Magnesium" }, 9)).toBe(true);
    expect("error" in planLog(base(), { kind: "supplement", name: "Iron" }, 9)).toBe(true);
  });
  it("mood uses the part of the day, and has an undo only when it replaces a check-in", () => {
    const p = ok(planLog(base(), { kind: "mood", mood: 4 }, 14));
    expect(p.taps[0]).toMatchObject({ kind: "checkin", part: "afternoon", mood: 4 });
    expect(p.undo).toBeNull();
    const d = { ...base(), checkins: [{ part: "afternoon" as const, mood: 2, note: "tired" }] } as DayData;
    expect(ok(planLog(d, { kind: "mood", mood: 4 }, 14)).undo).toEqual([{ kind: "checkin", part: "afternoon", mood: 2, note: "tired" }]);
  });
  it("gratitude can't be undone by Claude; meals undo to what was there", () => {
    expect(ok(planLog(base(), { kind: "gratitude", text: "  sunny   walk " }, 20))).toMatchObject({ taps: [{ kind: "gratAdd", text: "sunny walk" }], undo: null });
    const m = ok(planLog(base(), { kind: "meal", meal: "dinner", state: "out" }, 20));
    expect(m.undo).toEqual([{ kind: "meal", meal: "dinner", state: base().meals.dinner }]);
  });
  it("a workout needs a weekly target", () => {
    expect("error" in planLog(base(), { kind: "workout" }, 9)).toBe(true);
    const d = { ...base(), workout: { habitId: "wk", target: 3, doneToday: false, logged: false, week: 1, weeksInARow: 0 } } as DayData;
    expect(ok(planLog(d, { kind: "workout" }, 9)).summary).toBe("Logged a workout (2 this week)");
  });
  it("anything else is refused", () => {
    expect("error" in planLog(base(), { kind: "weight" }, 9)).toBe(true);
  });
});

describe("names, parts and the top three", () => {
  it("matches one name only", () => {
    const list = [{ name: "Read" }, { name: "Read aloud" }, { name: "Stretch" }];
    expect(findByName(list, "read")?.name).toBe("Read");
    expect(findByName(list, "stretching")?.name).toBe("Stretch");
    expect(findByName(list, "yoga")).toBeNull();
    expect(findByName([{ name: "Call Mom" }, { name: "Call Dad" }], "call")).toBeNull();
  });
  it("splits the day at noon and 5 pm", () => {
    expect([partOf(11), partOf(12), partOf(16), partOf(17)]).toEqual(["morning", "afternoon", "afternoon", "evening"]);
  });
  it("changes only the items that differ, with the old text as the undo", () => {
    const p = ok(planTopThree(base(), ["Taxes", "Groceries"]));
    expect(p.taps).toEqual([{ kind: "topText", position: 2, text: "Groceries" }]);
    expect(p.undo).toEqual([{ kind: "topText", position: 2, text: "Gym" }]);
    expect("error" in planTopThree(base(), ["Taxes", "Gym"])).toBe(true);
    expect("error" in planTopThree(base(), "Taxes")).toBe(true);
  });
});

describe("snapshot, quick replies and cost", () => {
  it("snapshot holds today's state, not ids", () => {
    const s = snapshot(base());
    expect(s.water).toEqual({ glasses: 3, target: 8 });
    expect(JSON.stringify(s)).not.toContain("habitId");
  });
  it("quick replies suit the time of day, three at most, no repeats", () => {
    for (const h of [7, 13, 21]) {
      const q = quickReplies(h, base());
      expect(q.length).toBeGreaterThan(0);
      expect(q.length).toBeLessThanOrEqual(3);
      expect(new Set(q).size).toBe(q.length);
    }
    expect(quickReplies(21, base())).toContain("Plan tomorrow");
  });
  it("costs $3 per million tokens in and $15 out", () => {
    expect(costCents(1_000_000, 0)).toBe(300);
    expect(costCents(0, 1_000_000)).toBe(1500);
    expect(costCents(2000, 300)).toBeCloseTo(1.05, 4);
  });
});
