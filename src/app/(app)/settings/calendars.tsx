"use client";

import { useState, useTransition } from "react";
import { addFeed, pauseFeed, removeFeed, retryFeed, updateFeed } from "../calendar-actions";
import { FAILS_BEFORE_WARNING, FEED_COLOR_IDS, FEED_COLORS, type FeedColor, type FeedInfo } from "@/lib/calendar/types";

/**
 * Calendars in Settings: any number of read-only calendar feeds (a school calendar, holidays,
 * the Coparent Sidekick link). Adding and changing open in place.
 */
export function CalendarSettings({ feeds, preview = false }: { feeds: FeedInfo[]; preview?: boolean }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {feeds.length === 0 && !adding && <p className="text-sm text-sub">No calendars yet. Add a school calendar, holidays, or the Coparent Sidekick link.</p>}
      {feeds.map((f) => (
        <FeedRow key={f.id} feed={f} preview={preview} />
      ))}
      {adding ? (
        <FeedForm
          preview={preview}
          submitLabel="Add calendar"
          onCancel={() => setAdding(false)}
          onSave={async (v) => {
            const r = await addFeed(v);
            if (r.ok) setAdding(false);
            return r;
          }}
        />
      ) : (
        <button type="button" className="btn-quiet self-start" onClick={() => setAdding(true)}>
          + Add calendar
        </button>
      )}
    </div>
  );
}

type Values = { name: string; url: string; color: FeedColor; showsOn: "today" | "week"; kidsDays: boolean; kidsMatch: string };
type Saved = { ok: true } | { ok: false; error: string };

function Swatch({ color, size = 12 }: { color: FeedColor; size?: number }) {
  return <span aria-hidden="true" className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: FEED_COLORS[color].hex }} />;
}

function FeedRow({ feed, preview }: { feed: FeedInfo; preview: boolean }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Saved>) =>
    start(async () => {
      if (preview) return;
      setError(null);
      const r = await fn().catch(() => ({ ok: false as const, error: "That didn't save. Try again." }));
      if (!r.ok) setError(r.error);
    });
  const failing = feed.failCount >= FAILS_BEFORE_WARNING && !feed.paused;

  if (editing) {
    return (
      <FeedForm
        preview={preview}
        initial={{ name: feed.name, url: "", color: feed.color, showsOn: feed.showsOn, kidsDays: feed.kidsDays, kidsMatch: feed.kidsMatch ?? "" }}
        linkHint={feed.linkHint}
        submitLabel="Save"
        onCancel={() => setEditing(false)}
        onSave={async (v) => {
          const r = await updateFeed(feed.id, {
            name: v.name,
            color: v.color,
            showsOn: v.showsOn,
            kidsDays: v.kidsDays,
            ...(v.url.trim() ? { url: v.url } : {}),
            ...(v.kidsMatch.trim() !== (feed.kidsMatch ?? "") ? { kidsMatch: v.kidsMatch } : {}), // only when changed
          });
          if (r.ok) setEditing(false);
          return r;
        }}
      />
    );
  }

  return (
    <div className={`rounded-2xl border p-3 flex flex-col gap-2 ${failing ? "border-[var(--amber-line)] bg-[var(--amber-bg)]" : "border-line"} ${pending ? "opacity-70" : ""}`}>
      <div className="flex items-center gap-3 min-h-11">
        <Swatch color={feed.color} />
        <div className="min-w-0 flex-1">
          <div className={`text-[15px] font-semibold truncate ${feed.paused ? "text-sub" : ""}`}>
            {feed.name}
            {feed.paused && <span className="text-xs font-normal text-sub"> · paused</span>}
          </div>
          <div className="text-xs text-sub truncate">
            {feed.linkHint} · {feed.showsOn === "today" ? "Today and Week" : "Week only"}
            {feed.kidsDays ? ` · kids' days${feed.kidsMatch ? ` (“${feed.kidsMatch}”)` : ""}` : ""}
          </div>
        </div>
        <button type="button" className="btn-quiet" onClick={() => setEditing(true)}>
          Change
        </button>
      </div>
      {failing && (
        <div role="status" className="flex items-center justify-between gap-3 text-sm">
          <span>
            Couldn&apos;t read this calendar the last {feed.failCount} times{feed.lastError ? `: ${feed.lastError}` : "."}
          </span>
          <button type="button" className="btn-quiet shrink-0" onClick={() => run(() => retryFeed(feed.id))}>
            Try again
          </button>
        </div>
      )}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="flex-1 min-w-[180px]">Remove {feed.name}? Its events leave Ember; nothing changes at the source.</span>
          <button type="button" className="btn-quiet" onClick={() => setConfirming(false)}>
            Keep
          </button>
          <button type="button" className="btn-quiet text-danger" onClick={() => run(() => removeFeed(feed.id))}>
            Remove
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" className="btn-quiet text-sm" onClick={() => run(() => pauseFeed(feed.id, !feed.paused))}>
            {feed.paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="btn-quiet text-sm" onClick={() => setConfirming(true)}>
            Remove
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function FeedForm({
  initial,
  linkHint,
  submitLabel,
  onSave,
  onCancel,
  preview,
}: {
  initial?: Values;
  linkHint?: string;
  submitLabel: string;
  onSave: (v: Values) => Promise<Saved>;
  onCancel: () => void;
  preview: boolean;
}) {
  const [v, setV] = useState<Values>(initial ?? { name: "", url: "", color: "orange", showsOn: "today", kidsDays: false, kidsMatch: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((x) => ({ ...x, [k]: val }));
  const editing = Boolean(initial);
  const save = () =>
    start(async () => {
      if (preview) return onCancel();
      setError(null);
      if (!v.name.trim()) return setError("Give the calendar a name.");
      if (!editing && !v.url.trim()) return setError("Paste the calendar's link.");
      const r = await onSave(v).catch(() => ({ ok: false as const, error: "That didn't save. Try again." }));
      if (!r.ok) setError(r.error);
    });

  return (
    <form
      className="rounded-2xl border border-accent-line bg-accent-soft p-3 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-xs text-sub">Name</span>
        <input className="field" value={v.name} maxLength={40} placeholder="School, Coparent, US holidays" onChange={(e) => set("name", e.target.value)} autoFocus />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-sub">{editing ? `Link (now ${linkHint}; leave empty to keep it)` : "Calendar link"}</span>
        <input
          className="field"
          value={v.url}
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="https://… or webcal://…"
          onChange={(e) => set("url", e.target.value)}
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-sub">Colour</span>
        <div role="radiogroup" aria-label="Colour" className="flex gap-2">
          {FEED_COLOR_IDS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={v.color === c}
              aria-label={FEED_COLORS[c].label}
              onClick={() => set("color", c)}
              className={`w-11 h-11 rounded-full flex items-center justify-center border ${v.color === c ? "border-text" : "border-transparent"}`}
            >
              <Swatch color={c} size={22} />
            </button>
          ))}
        </div>
      </div>
      <div role="radiogroup" aria-label="Shows on" className="grid grid-cols-2 gap-2">
        {(
          [
            ["today", "Today and Week"],
            ["week", "Week only"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={v.showsOn === id}
            onClick={() => set("showsOn", id)}
            className={`min-h-11 rounded-xl border text-sm font-semibold ${v.showsOn === id ? "border-accent bg-accent-soft" : "border-line"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="flex items-center justify-between gap-3 min-h-11">
        <span className="text-sm">
          Counts as kids&apos; days
          <span className="block text-xs text-sub">Days with an event from this calendar are shaded as kids&apos; days.</span>
        </span>
        <input type="checkbox" role="switch" className="w-5 h-5 accent-[var(--accent)]" checked={v.kidsDays} onChange={(e) => set("kidsDays", e.target.checked)} />
      </label>
      {v.kidsDays && (
        <label className="flex flex-col gap-1">
          <span className="text-sm">Only events whose name includes</span>
          <input
            className="field"
            value={v.kidsMatch}
            maxLength={60}
            placeholder="Empty: every event counts"
            autoCapitalize="off"
            onChange={(e) => set("kidsMatch", e.target.value)}
          />
          <span className="text-xs text-sub">For a calendar with both parents&apos; time, type the words that mark yours, like &ldquo;with Dad&rdquo;. Capitals don&apos;t matter.</span>
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn-quiet" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn-accent" disabled={pending}>
          {pending ? "Checking the link…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
