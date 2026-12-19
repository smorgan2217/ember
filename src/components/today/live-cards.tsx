"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Card, CardHead } from "./parts";
import { useDay } from "./day-state";
import { WaterGlass } from "./water-glass";
import { TIME_LABEL, type TimeOfDay } from "@/lib/day-data/types";

/** Cards with real, saved data (Sprint 1.3): Top 3, Water and Supplements. Edits open in place. */

function LoadFailed({ label }: { label: string }) {
  return (
    <Card label={label}>
      <CardHead title={label} sample={false} />
      <p className="text-sm text-sub">This didn&apos;t load. Reload the page to try again.</p>
    </Card>
  );
}

export function TopThree() {
  const { data, toggleTop, setTop, sample } = useDay();
  if (data.loadFailed) return <LoadFailed label="Top 3" />;
  const filled = data.top3.filter((t) => t.text.trim());
  return (
    <Card label="Top three">
      <CardHead title="Top 3" sample={sample} right={<span className="num">{filled.filter((t) => t.done).length}/{filled.length || 3}</span>} />
      {data.top3.map((t) => (
        <TopRow key={t.position} position={t.position} text={t.text} done={t.done} onToggle={() => toggleTop(t.position)} onSave={(v) => setTop(t.position, v)} />
      ))}
    </Card>
  );
}

function TopRow({ position, text, done, onToggle, onSave }: { position: 1 | 2 | 3; text: string; done: boolean; onToggle: () => void; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  const empty = !text.trim();
  const save = () => {
    if (cancelled.current) return; // Escape was pressed; the blur that follows must not save
    cancelled.current = true;
    setEditing(false);
    onSave(draft);
  };

  return (
    <div className="flex items-center gap-3 text-sm min-h-8">
      <input
        type="checkbox"
        checked={done}
        disabled={empty}
        onChange={onToggle}
        aria-label={empty ? `Item ${position} is empty` : `Done: ${text}`}
        className="w-[18px] h-[18px] shrink-0 accent-[var(--accent)] disabled:opacity-30"
      />
      {editing ? (
        <input
          ref={input}
          value={draft}
          maxLength={120}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              cancelled.current = true;
              setDraft(text);
              setEditing(false);
            }
          }}
          aria-label={`Top three item ${position}`}
          placeholder="What matters most today?"
          className="flex-1 min-w-0 bg-inset border border-accent-line rounded-lg px-2.5 py-1 outline-none text-sm"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            cancelled.current = false;
            setDraft(text);
            setEditing(true);
          }}
          className={`flex-1 min-w-0 text-left truncate rounded-lg -mx-1 px-1 py-1 hover:bg-white/5 ${empty ? "text-sub/70 italic" : done ? "text-sub line-through" : ""}`}
        >
          {empty ? "Add a priority…" : text}
        </button>
      )}
    </div>
  );
}

export function Water() {
  const { data, addWater, subWater, setupWater, sample } = useDay();
  const w = data.water;
  if (data.loadFailed) return <LoadFailed label="Water" />;
  if (!w) return <WaterSetup onSave={setupWater} sample={sample} />;
  return (
    <Card label="Water" className="flex-row! items-center gap-4!">
      <WaterGlass value={w.count} target={w.target} className="w-[46px] h-[80px] min-[1100px]:h-[64px]" />
      <div className="flex-1 min-w-0">
        <CardHead title={w.name} color="text-water" sample={sample} />
        <div>
          <span className="num text-[38px] font-bold">{w.count}</span>
          <span className="num text-base text-sub"> /{w.target} glasses</span>
        </div>
      </div>
      <div className="flex flex-col min-[1100px]:flex-row-reverse gap-2">
        <button type="button" aria-label="Add a glass" onClick={addWater} className="w-11 h-11 rounded-full bg-water text-[#06202e] text-[22px] font-bold active:scale-95 transition-transform">
          +
        </button>
        <button type="button" aria-label="Remove a glass" onClick={subWater} disabled={w.count === 0} className="w-11 h-11 rounded-full border border-line text-[22px] disabled:opacity-40">
          −
        </button>
      </div>
    </Card>
  );
}

function WaterSetup({ onSave, sample }: { onSave: (target: number) => Promise<boolean>; sample: boolean }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(8);
  const [busy, setBusy] = useState(false);
  return (
    <Card label="Water">
      <CardHead title="Water" color="text-water" sample={sample} />
      {!open ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-sub">Track glasses of water each day.</p>
          <button type="button" onClick={() => setOpen(true)} className="btn-quiet shrink-0">
            Set a goal
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm text-sub">Glasses a day</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Fewer" onClick={() => setTarget((t) => Math.max(1, t - 1))} className="w-11 h-11 rounded-full border border-line text-xl">
              −
            </button>
            <span className="num text-2xl font-bold w-8 text-center" aria-live="polite">
              {target}
            </span>
            <button type="button" aria-label="More" onClick={() => setTarget((t) => Math.min(40, t + 1))} className="w-11 h-11 rounded-full border border-line text-xl">
              +
            </button>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onSave(target);
              setBusy(false);
              if (ok) setOpen(false);
            }}
            className="btn-accent ml-auto"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      )}
    </Card>
  );
}

export function Supplements({ grow }: { grow?: boolean }) {
  const { data, toggleSupp, addSupp, sample } = useDay();
  const [adding, setAdding] = useState(false);
  const list = data.supplements;
  const taken = list.filter((s) => s.taken).length;
  if (data.loadFailed) return <LoadFailed label="Supplements" />;

  return (
    <Card label="Supplements" className={grow ? "flex-1 min-h-0" : ""}>
      <CardHead
        title="Supplements"
        sample={sample}
        right={
          <span className="flex items-center gap-2">
            {list.length > 0 && <span className="num">{taken}/{list.length}</span>}
            {list.length > 0 && !adding && (
              <button type="button" onClick={() => setAdding(true)} aria-label="Add a supplement" className="w-7 h-7 -my-1 rounded-full border border-line text-base leading-none">
                +
              </button>
            )}
          </span>
        }
      />
      {list.length === 0 && !adding && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-sub">Track the supplements you take.</p>
          <button type="button" onClick={() => setAdding(true)} className="btn-quiet shrink-0">
            Add
          </button>
        </div>
      )}
      {adding && <AddSupplement onAdd={addSupp} onDone={() => setAdding(false)} />}
      {list.length > 0 && (
        <div className={grow ? "flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto -mx-1 px-1" : "grid grid-cols-2 gap-2"}>
          {list.map((s) => (
            <button
              key={s.habitId}
              type="button"
              aria-pressed={s.taken}
              onClick={() => toggleSupp(s.habitId)}
              className={`rounded-xl px-3 text-[13px] font-semibold border flex items-center transition-colors ${grow ? "flex-1 min-h-[34px] max-h-[54px] justify-between" : "min-h-[38px] justify-center"} ${
                s.taken ? "bg-accent-soft text-accent border-accent-line" : "border-line"
              }`}
            >
              <span className="truncate">
                {s.taken ? "✓ " : ""}
                {s.name}
              </span>
              {grow && s.timeOfDay && <span className="text-xs font-medium text-sub shrink-0 ml-2">{TIME_LABEL[s.timeOfDay]}</span>}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

function AddSupplement({ onAdd, onDone }: { onAdd: (name: string, time: TimeOfDay) => Promise<boolean>; onDone: () => void }) {
  const [name, setName] = useState("");
  const [time, setTime] = useState<TimeOfDay>("morning");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    const ok = await onAdd(name, time);
    setBusy(false);
    if (ok) setName("");
  };
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-2.5">
      <div className="flex gap-2">
        <input
          autoFocus
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            if (e.key === "Escape") onDone();
          }}
          placeholder="Name, like Vitamin D"
          aria-label="Supplement name"
          className="field text-sm! min-h-10! flex-1 min-w-0"
        />
        <select value={time} onChange={(e) => setTime(e.target.value as TimeOfDay)} aria-label="Time of day" className="field text-sm! min-h-10! w-auto!">
          {(Object.keys(TIME_LABEL) as TimeOfDay[]).map((t) => (
            <option key={t} value={t}>
              {TIME_LABEL[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={submit} disabled={busy || !name.trim()} className="btn-accent min-h-10! py-0!">
          {busy ? "Adding…" : "Add"}
        </button>
        <button type="button" onClick={onDone} className="btn-quiet min-h-10! py-0!">
          Done
        </button>
        <Link href="/settings#habits" className="ml-auto text-xs text-sub underline underline-offset-4">
          Reorder or remove in Settings
        </Link>
      </div>
    </div>
  );
}

/** A short message at the bottom when a save fails. */
export function SaveError() {
  const { error, clearError } = useDay();
  if (!error) return null;
  return (
    <div role="alert" className="fixed left-1/2 -translate-x-1/2 bottom-24 sm:bottom-6 z-50 flex items-center gap-3 rounded-2xl bg-[var(--rail)] text-[#f5f5f7] px-4 py-3 text-sm shadow-[0_20px_50px_-20px_rgba(0,0,0,0.7)]">
      {error}
      <button type="button" onClick={clearError} className="text-[#a6a6ab] underline underline-offset-4">
        OK
      </button>
    </div>
  );
}
