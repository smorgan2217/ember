"use client";

import { useState, useTransition } from "react";
import { setLifeAreas } from "@/app/(app)/people-actions";
import { MAX_AREAS } from "@/lib/reviews";

/**
 * Settings > Life areas: the names and order rated in the weekly review. Changes apply from today
 * on; earlier reviews keep the names they were saved with.
 */
export function LifeAreas({ current, ready, preview = false }: { current: string[]; ready: boolean; preview?: boolean }) {
  const [list, setList] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const changed = JSON.stringify(list.map((a) => a.trim())) !== JSON.stringify(current);
  const move = (i: number, by: -1 | 1) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setList(next);
  };
  const save = () =>
    start(async () => {
      if (preview) return;
      setError(null);
      const r = await setLifeAreas(list.filter((a) => a.trim())).catch(() => ({ ok: false as const, error: "That didn't save. Try again." }));
      if (!r.ok) setError(r.error ?? "That didn't save.");
      else setSaved(true);
    });
  if (!ready) return <p className="text-sm text-[var(--amber)]">Life areas need Ember&apos;s database update 0012.</p>;
  return (
    <div className={`flex flex-col gap-2 ${pending ? "opacity-80" : ""}`}>
      <p className="text-sm text-sub">Rated 1 to 10 in each weekly review, in this order. Changes apply from today on.</p>
      {list.map((a, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input
            value={a}
            maxLength={30}
            aria-label={`Area ${i + 1}`}
            onChange={(e) => {
              setSaved(false);
              setList(list.map((x, j) => (j === i ? e.target.value : x)));
            }}
            className="field text-sm! flex-1 min-w-0"
          />
          <button type="button" aria-label={`Move ${a} up`} disabled={i === 0} onClick={() => move(i, -1)} className="w-10 h-10 rounded-full border border-line disabled:opacity-30">
            ↑
          </button>
          <button type="button" aria-label={`Move ${a} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)} className="w-10 h-10 rounded-full border border-line disabled:opacity-30">
            ↓
          </button>
          <button type="button" aria-label={`Remove ${a}`} disabled={list.length <= 1} onClick={() => setList(list.filter((_, j) => j !== i))} className="w-10 h-10 rounded-full border border-line text-danger disabled:opacity-30">
            ×
          </button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        {list.length < MAX_AREAS && (
          <button type="button" className="btn-quiet min-h-10! text-sm!" onClick={() => setList([...list, ""])}>
            + Add an area
          </button>
        )}
        <span className="flex-1 text-xs text-sub">{saved && !changed ? "Saved." : ""}</span>
        <button type="button" disabled={pending || !changed || !list.some((a) => a.trim())} className="btn-accent min-h-10! text-sm!" onClick={save}>
          Save
        </button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
