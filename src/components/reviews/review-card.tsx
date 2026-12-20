"use client";

import { useEffect, useState } from "react";
import { useDay } from "@/components/today/day-state";
import { SampleTag } from "@/components/today/parts";
import { saveReview } from "@/app/(app)/people-actions";
import { denverHour, draftFits, draftKey, mondayOf, openWeek, orderedRatings, weekLabel, type Draft, type Review } from "@/lib/reviews";

/**
 * The weekly review card (SPEC, Week view and weekly review): from Sunday 6 p.m. until the Saturday
 * after, write what went well, what was hard, one thing to try, and rate each life area 1–10.
 * Typing is kept on the device until it's saved, so a reload doesn't lose it; once saved it's in
 * Ember. On Week's other weeks, or once the week's review closes, it shows read only.
 */

/** The hour in Mountain Time, checked each minute so the card opens at 6 p.m. without a reload. */
export function useDenverHour(): number {
  const [hour, setHour] = useState(() => denverHour());
  useEffect(() => {
    const t = setInterval(() => setHour(denverHour()), 60_000);
    return () => clearInterval(t);
  }, []);
  return hour;
}

/** The review that's open now (this week's from Sunday 6 p.m., else last week's), and its saved copy. */
export function useOpenReview(): { weekStart: string; which: "this" | "last"; saved: Review | null; areas: string[] } | null {
  const { data } = useDay();
  const hour = useDenverHour();
  const r = data.reviews;
  const open = r?.previewOpen ? { weekStart: mondayOf(data.day), which: "this" as const } : openWeek(data.day, hour);
  if (!r || !open) return null;
  return { ...open, saved: open.which === "this" ? r.thisWeek : r.lastWeek, areas: r.areas };
}

function readDraft(key: string | null): Draft | null {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export function ReviewCard({ compact, className = "" }: { compact?: boolean; className?: string }) {
  const { data, sample } = useDay();
  const open = useOpenReview();
  const [editing, setEditing] = useState(false);
  if (!data.reviews) {
    return (
      <section className={`card p-4 flex flex-col gap-2 ${className}`} aria-label="Weekly review">
        <h2 className="label text-accent">Weekly review</h2>
        <p className="text-xs text-[var(--amber)]">The weekly review needs Ember&apos;s database update 0012.</p>
      </section>
    );
  }
  if (!open) {
    return (
      <section className={`card p-4 flex flex-col gap-2 ${className}`} aria-label="Weekly review">
        <h2 className="label text-sub">Weekly review</h2>
        <p className="text-xs text-sub">This week&apos;s review opens on Sunday at 6 pm.</p>
      </section>
    );
  }
  const title = open.which === "this" ? "This week's review" : `Last week's review · ${weekLabel(open.weekStart)}`;
  return (
    <section className={`card p-4 flex flex-col gap-2.5 border-accent-line! min-h-0 overflow-y-auto [&>*]:shrink-0 ${className}`} aria-label="Weekly review">
      <h2 className="label text-accent flex items-center gap-2">
        {title} {sample && <SampleTag />}
      </h2>
      {open.saved && !editing ? (
        <SavedReview r={open.saved} areas={open.areas} onEdit={() => setEditing(true)} />
      ) : (
        <ReviewForm key={open.weekStart} weekStart={open.weekStart} saved={open.saved} areas={open.areas} compact={compact} onSaved={() => setEditing(false)} />
      )}
    </section>
  );
}

export function SavedReview({ r, areas, onEdit }: { r: Review; areas: string[]; onEdit?: () => void }) {
  const ratings = orderedRatings(r, areas);
  return (
    <div className="flex flex-col gap-1.5">
      {r.wentWell && (
        <p className="text-sm">
          <b>Went well:</b> {r.wentWell}
        </p>
      )}
      {r.hard && (
        <p className="text-sm">
          <b>Hard:</b> {r.hard}
        </p>
      )}
      {r.tryNext && (
        <p className="text-sm">
          <b>Try next:</b> {r.tryNext}
        </p>
      )}
      {ratings.length > 0 && <p className="text-xs text-sub">{ratings.map(([a, v]) => `${a} ${v}`).join(" · ")}</p>}
      {onEdit && (
        <button type="button" className="btn-quiet min-h-9! text-[13px]! self-start" onClick={onEdit}>
          Change it
        </button>
      )}
    </div>
  );
}

function ReviewForm({ weekStart, saved, areas, compact, onSaved }: { weekStart: string; saved: Review | null; areas: string[]; compact?: boolean; onSaved: () => void }) {
  const { save, userId } = useDay();
  const key = userId ? draftKey(userId, weekStart) : null;
  const base = saved?.updatedAt ?? null;
  const [d, setDraft] = useState<Draft>({ wentWell: saved?.wentWell ?? "", hard: saved?.hard ?? "", tryNext: saved?.tryNext ?? "", ratings: saved?.ratings ?? {}, base });
  const [busy, setBusy] = useState(false);
  // What was typed on this device and not saved yet comes back after a reload, but only if it was
  // started from the review as it's saved now (a newer save from another device wins).
  useEffect(() => {
    const draft = readDraft(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring device storage once after the first render
    if (draftFits(draft, saved)) setDraft(draft);
    else if (draft && key) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* nothing to clear */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per week and person
  }, [key]);
  // Only typing writes a draft, so an untouched card never stores one.
  const setD = (next: Draft) => {
    const withBase = { ...next, base };
    setDraft(withBase);
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(withBase));
    } catch {
      /* storage may be unavailable */
    }
  };
  const set = (k: "wentWell" | "hard" | "tryNext") => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });
  const submit = async () => {
    setBusy(true);
    const ok = await save(() => saveReview(weekStart, d));
    setBusy(false);
    if (ok) {
      try {
        if (key) localStorage.removeItem(key);
      } catch {
        /* nothing to clear */
      }
      onSaved();
    }
  };
  const any = d.wentWell.trim() || d.hard.trim() || d.tryNext.trim() || Object.keys(d.ratings).length;
  return (
    <div className="flex flex-col gap-2.5">
      <label className="flex flex-col gap-1 text-xs text-sub">
        What went well
        <textarea value={d.wentWell} maxLength={1000} rows={compact ? 2 : 3} onChange={set("wentWell")} className="field text-sm! resize-none" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-sub">
        What was hard
        <textarea value={d.hard} maxLength={1000} rows={compact ? 2 : 3} onChange={set("hard")} className="field text-sm! resize-none" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-sub">
        One thing to try next week
        <input value={d.tryNext} maxLength={280} onChange={set("tryNext")} className="field text-sm!" />
      </label>
      <span className="text-xs text-sub">How did each area go? (1–10)</span>
      <div className="flex flex-col gap-1.5">
        {areas.map((a) => (
          <div key={a} className="flex items-center gap-2" role="radiogroup" aria-label={a}>
            <span className="text-[13px] w-[72px] shrink-0 truncate">{a}</span>
            <div className="grid grid-cols-10 gap-[3px] flex-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => {
                const on = d.ratings[a] === v;
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${a} ${v}`}
                    onClick={() => {
                      const ratings = { ...d.ratings };
                      if (on) delete ratings[a];
                      else ratings[a] = v;
                      setD({ ...d, ratings });
                    }}
                    className={`num min-h-7 rounded-md text-[11px] font-bold border ${on ? "bg-accent text-[#1a0b06] border-transparent" : "border-line text-sub"}`}
                  >
                    {v}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <button type="button" disabled={busy || !any} className="btn-accent min-h-10! text-[13px]!" onClick={submit}>
        {saved ? "Save changes" : "Save the review"}
      </button>
    </div>
  );
}
