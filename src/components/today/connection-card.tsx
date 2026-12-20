"use client";

import { useState } from "react";
import { Card, CardHead } from "./parts";
import { useDay } from "./day-state";
import { addPerson, removePerson, snoozePerson, updatePerson } from "@/app/(app)/people-actions";
import { dueText, everyText, isDue, isSnoozed, sinceText, type Person } from "@/lib/people";
import { Text } from "./experiment-card";

/**
 * The Connection card (Sprint 3.5, Seth's pick A): people sorted by who's due. Done marks a reach-out
 * for today and starts their clock again (tap again to take it back). Tap a name to change how and how
 * often, snooze a week, or remove them, in place.
 */
export function ConnectionCard({ grow }: { grow?: boolean }) {
  const { data, sample } = useDay();
  const [adding, setAdding] = useState(false);
  if (data.loadFailed) return null;
  const p = data.people;
  return (
    <Card label="Connection" className={`min-h-0 overflow-y-auto [&>*]:shrink-0 ${grow ? "flex-1" : "max-h-[45%] max-sm:max-h-none"}`}>
      <CardHead title="Connection" color="text-text" sample={sample} right={p ? `${p.weekCount} this week` : undefined} />
      {!p ? (
        <p className="text-xs text-[var(--amber)]">Reach-outs need Ember&apos;s database update 0012.</p>
      ) : (
        <>
          {p.list.length === 0 && !adding && <p className="text-[13px] text-sub -mt-1">Add the people you want to keep in touch with, and how often.</p>}
          <div className="flex flex-col">
            {p.list.map((x) => (
              <PersonRow key={x.id} p={x} />
            ))}
          </div>
          {adding ? (
            <PersonEditor onDone={() => setAdding(false)} />
          ) : (
            <button type="button" className="btn-quiet min-h-9! text-[13px]! self-start" onClick={() => setAdding(true)}>
              + Add a person
            </button>
          )}
        </>
      )}
    </Card>
  );
}

function PersonRow({ p }: { p: Person }) {
  const { data, toggleReach } = useDay();
  const [open, setOpen] = useState(false);
  const due = isDue(p, data.day);
  const meta = [p.how, everyText(p.everyDays), dueText(p, data.day)].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 min-h-11">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left">
          <span className="block text-sm font-semibold truncate">{p.name}</span>
          <span className={`block text-xs truncate ${due ? "text-accent" : "text-sub"}`}>{meta}</span>
        </button>
        <button
          type="button"
          aria-pressed={p.doneToday}
          aria-label={p.doneToday ? `Reached ${p.name} today; tap to take it back` : `Mark ${p.name} reached today`}
          onClick={() => toggleReach(p.id)}
          className={`min-h-[34px] px-3 rounded-[9px] text-xs font-semibold border shrink-0 ${
            p.doneToday ? "bg-green text-[#06210f] border-transparent" : due ? "bg-accent-soft text-accent border-accent-line" : "border-line text-sub"
          }`}
        >
          {p.doneToday ? "✓ Done" : "Done"}
        </button>
      </div>
      {open && <PersonEditor p={p} onDone={() => setOpen(false)} />}
    </div>
  );
}

const HOWS = ["Call", "Text", "Visit", "Coffee"];
const GAPS: [number, string][] = [
  [7, "Week"],
  [14, "2 weeks"],
  [30, "Month"],
  [90, "3 months"],
];

/** Adding someone, or changing them, in place. */
function PersonEditor({ p, onDone }: { p?: Person; onDone: () => void }) {
  const { data, save } = useDay();
  const [name, setName] = useState(p?.name ?? "");
  const [how, setHow] = useState(p?.how ?? "");
  const [every, setEvery] = useState(p?.everyDays ?? 14);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    const ok = await save(fn);
    setBusy(false);
    if (ok) onDone();
  };
  const snoozed = p ? isSnoozed(p, data.day) : false;
  return (
    <div className="rounded-2xl border border-accent-line bg-inset p-3 flex flex-col gap-2">
      <Text label="Name" value={name} max={40} onChange={setName} autoFocus={!p} />
      <span className="text-xs text-sub">How</span>
      <div className="flex gap-1 flex-wrap">
        {HOWS.map((h) => {
          const on = how.toLowerCase() === h.toLowerCase();
          return (
            <button key={h} type="button" aria-pressed={on} onClick={() => setHow(on ? "" : h.toLowerCase())} className={`min-h-9 px-3 rounded-lg text-xs font-semibold border ${on ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}>
              {h}
            </button>
          );
        })}
      </div>
      <span className="text-xs text-sub">How often</span>
      <div className="flex gap-1">
        {GAPS.map(([n, label]) => (
          <button key={n} type="button" aria-pressed={every === n} onClick={() => setEvery(n)} className={`flex-1 min-h-9 rounded-lg text-xs font-semibold border ${every === n ? "bg-accent-soft text-accent border-accent-line" : "border-line"}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-sub flex-1">Every {every} {every === 1 ? "day" : "days"}</span>
        <button type="button" aria-label="Fewer days" disabled={every <= 1} onClick={() => setEvery(Math.max(1, every - 1))} className="w-9 h-9 rounded-full border border-line text-lg disabled:opacity-30">
          −
        </button>
        <button type="button" aria-label="More days" disabled={every >= 365} onClick={() => setEvery(Math.min(365, every + 1))} className="w-9 h-9 rounded-full border border-line text-lg disabled:opacity-30">
          +
        </button>
      </div>
      {p && <div className="text-xs text-sub">Last reached: {sinceText(p, data.day)}</div>}
      {confirm && p ? (
        <div className="flex gap-2 items-center">
          <span className="text-xs flex-1">Remove {p.name}? Past reach-outs stay.</span>
          <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={() => setConfirm(false)}>
            Keep
          </button>
          <button type="button" disabled={busy} className="btn-quiet min-h-9! text-[13px]! text-danger!" onClick={() => go(() => removePerson(p.id))}>
            Remove
          </button>
        </div>
      ) : (
        <div className="flex gap-2 items-center flex-wrap">
          {p && (
            <>
              <button type="button" className="btn-quiet min-h-9! text-[13px]! text-danger!" onClick={() => setConfirm(true)}>
                Remove
              </button>
              <button type="button" disabled={busy} className="btn-quiet min-h-9! text-[13px]!" onClick={() => go(() => snoozePerson(p.id, !snoozed))}>
                {snoozed ? "Wake" : "Snooze a week"}
              </button>
            </>
          )}
          <span className="flex-1" />
          <button type="button" className="btn-quiet min-h-9! text-[13px]!" onClick={onDone}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !name.trim()}
            className="btn-accent min-h-9! px-4! text-[13px]!"
            onClick={() => go(() => (p ? updatePerson(p.id, { name, how, everyDays: every }) : addPerson({ name, how, everyDays: every })))}
          >
            {p ? "Save" : "Add"}
          </button>
        </div>
      )}
    </div>
  );
}
