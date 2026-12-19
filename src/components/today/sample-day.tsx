"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { SAMPLE } from "./sample";

/**
 * The sample day, shared by the Today cards and the edge menu so a tap in one shows in the other.
 * Sprint 1.3 replaces this with the person's real, saved day.
 */
type SampleDay = {
  water: number;
  addWater: () => void;
  subWater: () => void;
  top: boolean[];
  toggleTop: (i: number) => void;
  supps: boolean[];
  toggleSupp: (i: number) => void;
  mood: number | null;
  setMood: (m: number) => void;
  done: number;
  total: number;
};

const Ctx = createContext<SampleDay | null>(null);

export function SampleDayProvider({ children }: { children: ReactNode }) {
  const [water, setWater] = useState(SAMPLE.water.logged);
  const [top, setTop] = useState(SAMPLE.top3.map((t) => t.done));
  const [supps, setSupps] = useState(SAMPLE.supplements.map((s) => s.taken));
  const [mood, setMood] = useState<number | null>(3);

  const done = [water >= SAMPLE.water.target, ...top, ...supps].filter(Boolean).length;
  const value: SampleDay = {
    water,
    addWater: () => setWater((w) => Math.min(SAMPLE.water.target, w + 1)),
    subWater: () => setWater((w) => Math.max(0, w - 1)),
    top,
    toggleTop: (i) => setTop((t) => t.map((v, j) => (j === i ? !v : v))),
    supps,
    toggleSupp: (i) => setSupps((s) => s.map((v, j) => (j === i ? !v : v))),
    mood,
    setMood,
    done,
    total: 1 + top.length + supps.length,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSampleDay(): SampleDay {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSampleDay needs SampleDayProvider");
  return v;
}
