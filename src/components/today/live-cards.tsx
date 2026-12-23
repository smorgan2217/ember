"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Card, CardHead, SampleTag } from "./parts";
import { useDay } from "./day-state";
import { WaterGlass } from "./water-glass";
import { GoalStrip } from "@/components/goals/goals";
import { MOODS, STREAK_LABEL, TIME_LABEL, weekColor, weekLabel, type WeekKey, type DayPart, type StreakKey, type TimeOfDay } from "@/lib/day-data/types";
import { dayPart } from "@/lib/day";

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
  const { data, toggleTop, setTop, moveTop, carry, sample } = useDay();
  const [dragFrom, setDragFrom] = useState<1 | 2 | 3 | null>(null);
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const card = useRef<HTMLElement>(null);
  if (data.loadFailed) return <LoadFailed label="Top 3" />;
  const move = (from: 1 | 2 | 3, to: number) => {
    if (to < 1 || to > 3) return;
    moveTop(from, to as 1 | 2 | 3);
    const text = data.top3.find((t) => t.position === from)?.text ?? "";
    setAnnounce(`Moved "${text}" to ${to}.`);
    // Keep focus on the item that moved.
    requestAnimationFrame(() => card.current?.querySelector<HTMLElement>(`[data-top-text="${to}"]`)?.focus());
  };
  const filled = data.top3.filter((t) => t.text.trim());
  return (
    <Card label="Top three" ref={card}>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
      <CardHead title="Top 3" sample={sample} right={<span className="num">{filled.filter((t) => t.done).length}/{filled.length || 3}</span>} />
      {data.top3.map((t) => (
        <div
          key={t.position}
          draggable={Boolean(t.text.trim()) && editingRow !== t.position}
          onDragStart={(e) => {
            setDragFrom(t.position);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => dragFrom && e.preventDefault()}
          onDrop={() => {
            if (dragFrom) moveTop(dragFrom, t.position);
            setDragFrom(null);
          }}
          onDragEnd={() => setDragFrom(null)}
          className={`rounded-lg transition-opacity ${dragFrom === t.position ? "opacity-40" : ""}`}
        >
          <TopRow
            position={t.position}
            text={t.text}
            done={t.done}
            onToggle={() => toggleTop(t.position)}
            onSave={(v) => setTop(t.position, v)}
            onMove={(dir) => move(t.position, t.position + dir)}
            onEditing={(on) => setEditingRow(on ? t.position : null)}
          />
        </div>
      ))}
      {data.carryOver.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-sub">
          <span>From yesterday:</span>
          {data.carryOver.map((c) => (
            <button key={c} type="button" onClick={() => carry(c)} className="min-h-7 px-2.5 rounded-full border border-line text-text hover:border-accent-line" title="Move to today">
              + {c}
            </button>
          ))}
        </div>
      )}
      <GoalStripFor habitKey="top3" />
    </Card>
  );
}

function TopRow({
  position,
  text,
  done,
  onToggle,
  onSave,
  onMove,
  onEditing,
}: {
  position: 1 | 2 | 3;
  text: string;
  done: boolean;
  onToggle: () => void;
  onSave: (v: string) => void;
  onMove: (dir: -1 | 1) => void;
  onEditing: (on: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    if (editing) input.current?.focus();
    onEditing(editing);
  }, [editing, onEditing]);
  const empty = !text.trim();
  const save = () => {
    if (cancelled.current) return; // Escape was pressed; the blur that follows must not save
    cancelled.current = true;
    setEditing(false);
    onSave(draft);
  };

  return (
    <div className="group flex items-center gap-3 text-sm min-h-8">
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
          onKeyDown={(e) => {
            // Alt (Option) with an arrow moves the item up or down.
            if (!e.altKey || empty) return;
            if (e.key === "ArrowUp") onMove(-1);
            if (e.key === "ArrowDown") onMove(1);
          }}
          data-top-text={position}
          title={empty ? undefined : "Tap to edit · drag to reorder"}
          className={`flex-1 min-w-0 text-left truncate rounded-lg -mx-1 px-1 py-1 hover:bg-white/5 ${empty ? "text-sub/70 italic" : done ? "text-sub line-through" : "cursor-grab"}`}
        >
          {empty ? "Add a priority…" : text}
        </button>
      )}
      {!editing && !empty && (
        <span className="flex shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
          <button type="button" aria-label={`Move "${text}" up`} disabled={position === 1} onClick={() => onMove(-1)} className="w-7 h-8 text-sub disabled:opacity-20">
            ↑
          </button>
          <button type="button" aria-label={`Move "${text}" down`} disabled={position === 3} onClick={() => onMove(1)} className="w-7 h-8 text-sub disabled:opacity-20">
            ↓
          </button>
        </span>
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
      <GoalStripFor habitKey="water" />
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
    <Card label="Supplements" className={grow ? "flex-1 min-h-[112px]" : ""}>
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
      <GoalStripFor habitKey="supplements" />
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
  const { error, clearError, unsent } = useDay();
  if (!error && unsent > 0) {
    return (
      <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-24 sm:bottom-6 z-50 rounded-2xl bg-[var(--rail)] text-[#f5f5f7] px-4 py-3 text-sm shadow-[0_20px_50px_-20px_rgba(0,0,0,0.7)]">
        {unsent === 1 ? "1 tap" : `${unsent} taps`} saved on this device. Sending when the connection is back.
      </div>
    );
  }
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

// ---- Sprint 1.4: check-in, gratitude, streaks and the week ----

const PART_LABEL: Record<DayPart, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

export function CheckIn() {
  const { data, checkin, sample } = useDay();
  const part = useCurrentPart();
  const [noteOpen, setNoteOpen] = useState(false);
  if (data.loadFailed) return <LoadFailed label="Check-in" />;
  const mine = data.checkins.find((c) => c.part === part);
  const earlier = data.checkins.filter((c) => c.part !== part);

  return (
    <Card label="Check-in">
      <CardHead title="Check-in" sample={sample} right={`How's your ${PART_LABEL[part].toLowerCase()}?`} />
      <div className="flex gap-1.5" role="group" aria-label={`Mood this ${PART_LABEL[part].toLowerCase()}`}>
        {MOODS.map((m, i) => {
          const on = mine?.mood === i + 1;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              onClick={() => {
                checkin(part, i + 1, mine?.note ?? "");
                if (!mine) setNoteOpen(true);
              }}
              className={`flex-1 min-h-10 rounded-[10px] text-xs font-semibold border transition-colors ${on ? "bg-[#f0562c] text-[#1a0b06] border-transparent shadow-[0_0_22px_-4px_var(--glow-lg)]" : "border-line"}`}
            >
              {m}
            </button>
          );
        })}
      </div>
      {mine && (noteOpen || mine.note) && <CheckinNote key={`${part}:${mine.note}`} initial={mine.note} onSave={(n) => n !== mine.note && checkin(part, mine.mood, n)} />}
      {earlier.length > 0 && (
        <div className="text-xs text-sub min-[1100px]:[@media(max-height:760px)]:hidden">
          {earlier.map((c) => `${PART_LABEL[c.part]}: ${MOODS[c.mood - 1]}`).join(" · ")}
        </div>
      )}
      <GoalStripFor habitKey="checkin" />
    </Card>
  );
}

function CheckinNote({ initial, onSave }: { initial: string; onSave: (note: string) => void }) {
  const [note, setNote] = useState(initial);
  return (
    <input
      value={note}
      maxLength={280}
      onChange={(e) => setNote(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      onBlur={() => onSave(note)}
      placeholder="A few words, if you like (Return to save)"
      aria-label="Check-in note"
      className="field text-[13px]! min-h-9! py-1.5!"
    />
  );
}

/** The part of the day now, updated as the day goes on. */
function useCurrentPart(): DayPart {
  const [part, setPart] = useState<DayPart>(() => dayPart());
  useEffect(() => {
    const t = setInterval(() => setPart(dayPart()), 60_000);
    return () => clearInterval(t);
  }, []);
  return part;
}

export function Gratitude({ grow }: { grow?: boolean }) {
  const { data, addGrat, editGrat, sample } = useDay();
  const [draft, setDraft] = useState("");
  const g = data.gratitude;
  const target = g.target ?? 3;
  if (data.loadFailed) return <LoadFailed label="Grateful for" />;
  return (
    <Card tone="amber" label="Gratitude" className={grow ? "flex-1 min-h-[112px]" : ""}>
      <CardHead title={`Grateful for · ${g.entries.length} of ${target}`} color="text-amber" sample={sample} />
      <div className={grow ? "flex-1 min-h-0 overflow-y-auto flex flex-col" : "flex flex-col"}>
        {g.entries.map((e) => (
          <GratitudeLine key={e.position} text={e.text} onSave={(t) => editGrat(e.position, t)} />
        ))}
        {grow &&
          Array.from({ length: Math.max(0, target - g.entries.length) }, (_, i) => (
            <div key={`blank-${i}`} aria-hidden="true" className="min-h-[34px] max-h-[44px] flex-1 shrink-0 border-b border-dashed border-[var(--amber-line)]" />
          ))}
        {g.entries.length === 0 && !grow && <p className="text-sm text-sub">{target === 1 ? "One small thing" : `${target} small things`} that went right today.</p>}
      </div>
      <label htmlFor={grow ? "grateful" : "grateful-phone"} className="sr-only">
        Add something you are grateful for
      </label>
      <input
        id={grow ? "grateful" : "grateful-phone"}
        value={draft}
        maxLength={120}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            addGrat(draft);
            setDraft("");
          }
        }}
        disabled={g.entries.length >= 10}
        placeholder={g.entries.length === 0 ? "Something you're grateful for… (Return)" : "Add another… (Return)"}
        className="field text-[13px]! min-h-10! shrink-0"
      />
      <GoalStripFor habitKey="gratitude" />
    </Card>
  );
}

function GratitudeLine({ text, onSave }: { text: string; onSave: (t: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const handled = useRef(false);
  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        maxLength={120}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            handled.current = true;
            setEditing(false);
            if (draft.trim() !== text) onSave(draft);
          }
          if (e.key === "Escape") {
            handled.current = true;
            setDraft(text);
            setEditing(false);
          }
        }}
        onBlur={() => {
          if (handled.current) return;
          setEditing(false);
          if (draft.trim() !== text) onSave(draft);
        }}
        aria-label="Edit gratitude entry (clear it to remove)"
        className="text-sm min-h-[34px] shrink-0 bg-inset border-b border-[var(--amber)] px-1 outline-none"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        handled.current = false;
        setDraft(text);
        setEditing(true);
      }}
      title="Tap to edit; clear it to remove"
      className="text-sm text-left min-h-[34px] shrink-0 flex items-center border-b border-[var(--amber-line)] hover:bg-white/5"
    >
      {text}
    </button>
  );
}

const STREAK_COLOR: Record<StreakKey, string> = {
  water: "var(--water)",
  supplements: "var(--accent)",
  gratitude: "var(--amber)",
  checkin: "var(--green)",
  top3: "#ff8a4d",
};

/** The three chosen streaks in one compact card: current, with the best below. */
export function Streaks() {
  const { data, sample } = useDay();
  if (data.loadFailed) return null;
  return (
    <section aria-label={sample ? "Streaks (sample)" : "Streaks"} className="card rounded-[18px]! px-3.5 py-2.5 grid grid-cols-3 gap-1.5 relative">
      {sample && (
        <span className="absolute top-1.5 right-2.5">
          <SampleTag />
        </span>
      )}
      {data.streaks.map((s) => (
        <div key={s.key} className="flex flex-col items-center text-center" title={`${STREAK_LABEL[s.key]}: ${s.current} days now, best ${s.best}`}>
          <span className="num font-bold leading-tight text-[26px]" style={{ color: STREAK_COLOR[s.key], textShadow: `0 0 22px ${STREAK_COLOR[s.key]}` }}>
            {s.current}
          </span>
          <span className="text-[11px] text-sub leading-snug">
            {STREAK_LABEL[s.key].toLowerCase()} · best {s.best}
          </span>
        </div>
      ))}
    </section>
  );
}

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** This week, one square per habit group per day. Fills the spare height on desktop. */
export function ThisWeek() {
  const { data, sample } = useDay();
  return (
    <Card label="This week" className="flex-1 min-h-0 gap-1.5! overflow-y-auto">
      <CardHead title="This week" sample={sample} right="Mon–Sun" />
      {data.loadFailed ? (
        <p className="text-sm text-sub">This didn&apos;t load. Reload the page to try again.</p>
      ) : data.week.length === 0 ? (
        <p className="text-sm text-sub">Your week fills in as you log.</p>
      ) : (
        <>
          <div className="grid grid-cols-[92px_repeat(7,minmax(0,1fr))] gap-1 text-[11px] text-sub">
            <span />
            {DAY_LETTERS.map((d, i) => (
              <span key={i} className={`text-center ${i === data.weekToday ? "font-bold text-accent" : ""}`}>
                {d}
              </span>
            ))}
          </div>
          {data.week.map((r) => (
            <div
              key={r.key}
              className="flex-1 min-h-[18px] max-h-10 grid grid-cols-[92px_repeat(7,minmax(0,1fr))] gap-1"
              role="img"
              aria-label={`${weekLabel(r)}: met on ${r.days.filter((d) => d === "met").length} days this week`}
            >
              <span className="text-xs font-semibold self-center truncate">{weekLabel(r)}</span>
              {r.days.map((d, i) => (
                <span
                  key={i}
                  className={`rounded-md ${i === data.weekToday ? "ring-1 ring-accent-line" : ""}`}
                  style={{
                    background: d === "met" ? weekColor(r.key) : d === "part" ? "color-mix(in srgb, " + weekColor(r.key) + " 35%, transparent)" : d === "missed" ? "var(--accent-soft)" : "var(--track)",
                  }}
                />
              ))}
            </div>
          ))}
        </>
      )}
    </Card>
  );
}

/** A habit's goal, shown inside its card (Settings can turn this off). */
function GoalStripFor({ habitKey }: { habitKey: WeekKey }) {
  const { data, save } = useDay();
  return <GoalStrip habitKey={habitKey} d={data} save={save} />;
}
