"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { canLog, dayNumber, reviewDue, RUN_DAYS, stats } from "@/lib/experiments";
import { Spark } from "@/components/icons";
import { SampleTag } from "@/components/today/parts";
import { SAMPLE } from "@/components/today/sample";
import { useDay } from "@/components/today/day-state";
import { TIME_LABEL } from "@/lib/day-data/types";
import { WaterGlass } from "@/components/today/water-glass";
import { ThemePicker } from "@/app/(app)/settings/theme-picker";
import { SidePicker } from "@/app/(app)/settings/side-picker";
import type { MenuSide } from "@/lib/menu-side";
import { SignOutButton } from "@/components/sign-out-button";
import type { ThemeId } from "@/lib/theme";

function Head({ title, color, onClose, sample = true }: { title: string; color: string; onClose: () => void; sample?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2">
        <span className={`label ${color}`}>{title}</span>
        {sample && <SampleTag />}
      </span>
      <CloseButton onClose={onClose} />
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" aria-label="Close" onClick={onClose} className="w-9 h-9 rounded-full border border-line text-text flex items-center justify-center text-lg leading-none">
      ×
    </button>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <div className="h-full overflow-y-auto px-5 py-[18px] flex flex-col gap-3.5">{children}</div>;
}

export function WaterPanel({ onClose }: { onClose: () => void }) {
  const { data, addWater, subWater, sample } = useDay();
  const w = data.water;
  return (
    <Body>
      <Head title="Water" color="text-water" onClose={onClose} sample={sample} />
      {!w ? (
        <p className="text-sm text-sub">Set a daily water goal on the Water card on Today.</p>
      ) : (
        <>
          <div className="flex items-end gap-3">
            <WaterGlass value={w.count} target={w.target} className="w-10 h-14" />
            <div>
              <span className="num text-5xl font-bold leading-none">{w.count}</span>
              <span className="num text-lg text-sub"> / {w.target} glasses</span>
            </div>
          </div>
          {w.target <= 12 ? (
            <div className="grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${w.target}, minmax(0, 1fr))` }} role="img" aria-label={`${w.count} of ${w.target} glasses`}>
              {Array.from({ length: w.target }, (_, i) => (
                <span key={i} className={`h-[34px] rounded-lg transition-colors duration-300 ${i < w.count ? "bg-[linear-gradient(180deg,var(--water),var(--water-2))]" : "bg-white/10"}`} />
              ))}
            </div>
          ) : (
            <div className="h-[34px] rounded-lg bg-white/10 overflow-hidden" role="img" aria-label={`${w.count} of ${w.target} glasses`}>
              <div className="h-full bg-[linear-gradient(90deg,var(--water-2),var(--water))] transition-[width] duration-500" style={{ width: `${Math.min(100, (w.count / w.target) * 100)}%` }} />
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={addWater} className="flex-1 min-h-11 rounded-xl bg-water text-[#06202e] text-[15px] font-bold active:scale-[0.97] transition-transform">
              + Glass
            </button>
            <button type="button" onClick={subWater} disabled={w.count === 0} className="min-h-11 px-4 rounded-xl border border-white/15 text-sm font-semibold disabled:opacity-40">
              Undo
            </button>
          </div>
          {sample && <div className="text-xs text-sub">{SAMPLE.streaks[0].n}-day streak · {SAMPLE.streaks[0].meta.split("· ")[1]}</div>}
        </>
      )}
    </Body>
  );
}

export function MovePanel({ onClose }: { onClose: () => void }) {
  const { data, rateSession, sample } = useDay();
  const r = data.experiment?.running ?? null;
  const loggable = r ? canLog(r, data.day) : false;
  const n = r ? dayNumber(r.startDay, data.day) : 0;
  const todays = r && loggable ? r.sessions[n - 1] : null;
  const s = r ? stats(r.sessions) : null;
  return (
    <Body>
      <Head title="Move · workout experiment" color="text-accent" onClose={onClose} sample={sample} />
      {!data.experiment ? (
        <div className="text-[13px] text-sub">Workout experiments need Ember&apos;s database update 0011.</div>
      ) : !r ? (
        <div className="text-[13px] text-sub">No experiment running. Pick or add one on the Workout card on Today.</div>
      ) : (
        <>
          <div className="text-[17px] font-bold leading-snug">{r.title}</div>
          <div className="text-[13px] text-sub">
            Day {Math.min(n, RUN_DAYS)} of {RUN_DAYS}
            {s && s.count > 0 && ` · ${s.count} ${s.count === 1 ? "session" : "sessions"}, average ${s.average}`}
            {reviewDue(r, data.day) && " · review on the Workout card"}
          </div>
          {loggable && (
            <>
              <span className="label text-sub">How much did you enjoy today&apos;s? (1–10)</span>
              <div className="grid grid-cols-5 gap-[5px]" role="radiogroup" aria-label="Enjoyment">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={todays?.enjoyment === v}
                    onClick={() => rateSession(r.id, todays?.enjoyment === v ? null : v, todays?.note ?? "")}
                    className={`num min-h-10 rounded-[10px] text-[13px] font-bold border ${todays?.enjoyment === v ? "bg-accent text-[#1a0b06] border-transparent" : "border-line"}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="text-xs text-sub">Tap again to clear. Add a note on the Workout card.</div>
            </>
          )}
        </>
      )}
    </Body>
  );
}

export function HabitsPanel({ onClose }: { onClose: () => void }) {
  const { data, toggleTop, toggleSupp, done, total, sample } = useDay();
  const w = data.water;
  const rows = [
    ...(w ? [{ key: "water", label: `${w.name} ${w.target} glasses`, on: w.count >= w.target, toggle: undefined as undefined | (() => void) }] : []),
    ...data.top3.filter((t) => t.text.trim()).map((t) => ({ key: `top-${t.position}`, label: t.text, on: t.done, toggle: () => toggleTop(t.position) })),
    ...data.supplements.map((s) => ({ key: s.habitId, label: `${s.name}${s.timeOfDay ? ` · ${TIME_LABEL[s.timeOfDay]}` : ""}`, on: s.taken, toggle: () => toggleSupp(s.habitId) })),
  ];
  return (
    <Body>
      <Head title={`Today · ${done} of ${total}`} color="text-green" onClose={onClose} sample={sample} />
      {rows.length === 0 ? (
        <p className="text-sm text-sub">Set up water, supplements or your top three on Today, and they show here.</p>
      ) : (
        <div className="flex flex-col overflow-y-auto">
          {rows.map((r) => (
            <button
              key={r.key}
              type="button"
              role="checkbox"
              aria-checked={r.on}
              disabled={!r.toggle}
              onClick={r.toggle}
              className="flex items-center gap-2.5 min-h-[38px] text-sm text-left border-b border-white/7"
            >
              <span className={`w-[18px] h-[18px] shrink-0 rounded-md border-[1.5px] flex items-center justify-center text-[11px] font-extrabold text-[#06120b] transition-colors ${r.on ? "bg-green border-green" : "border-white/30"}`}>
                {r.on ? "✓" : ""}
              </span>
              <span className={`truncate ${r.on ? "text-sub" : ""}`}>{r.label}</span>
            </button>
          ))}
        </div>
      )}
    </Body>
  );
}

export function ClaudePanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="h-full flex flex-col">
      <div className="px-[18px] pt-4 pb-3 flex items-center gap-2.5 border-b border-line">
        <span className="w-[30px] h-[30px] rounded-full flex items-center justify-center bg-[linear-gradient(135deg,#ff8a4d,#e8402a)] text-[#1a0b06]">
          <Spark size={18} />
        </span>
        <div className="flex-1">
          <div className="text-[15px] font-bold flex items-center gap-2">
            Claude <SampleTag />
          </div>
          <div className="text-xs text-sub">Chat arrives in Milestone 4</div>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="flex-1 overflow-hidden px-4 py-3.5 flex flex-col justify-end gap-2.5">
        {SAMPLE.chat.map((m, i) => (
          <div
            key={i}
            className={`max-w-[88%] px-3 py-2.5 text-sm leading-snug ${
              m.from === "you" ? "self-end rounded-[16px_16px_4px_16px] bg-[#f0562c] text-[#1a0b06]" : "self-start rounded-[16px_16px_16px_4px] bg-bubble"
            }`}
          >
            {m.text}
          </div>
        ))}
      </div>
      <div className="px-4 pb-2.5 flex flex-wrap gap-1.5">
        {SAMPLE.quickReplies.map((q) => (
          <span key={q} className="min-h-8 px-3 inline-flex items-center rounded-full text-xs font-semibold border border-line text-sub">
            {q}
          </span>
        ))}
      </div>
      <div className="px-4 pb-4 flex gap-2">
        <label htmlFor="edge-claude-msg" className="sr-only">
          Message Claude
        </label>
        <input id="edge-claude-msg" disabled placeholder="Ask or log anything…" className="field rounded-full! text-sm! flex-1 min-w-0 opacity-70" />
        <button type="button" disabled aria-label="Send" className="w-11 h-11 shrink-0 rounded-full bg-[linear-gradient(135deg,#ff8a4d,#e8502a)] text-[#1a0b06] opacity-60 flex items-center justify-center">
          ↑
        </button>
      </div>
    </div>
  );
}

export function SettingsPanel({ onClose, theme, side, version, isAdmin }: { onClose: () => void; theme: ThemeId; side: MenuSide; version: string; isAdmin: boolean }) {
  const links = [
    { href: "/settings#account", label: "Account and sign-in" },
    ...(isAdmin ? [{ href: "/settings#invites", label: "Invites" }] : []),
  ];
  return (
    <Body>
      <div className="flex items-center justify-between">
        <span className="text-base font-bold">Settings</span>
        <span className="flex items-center gap-3">
          <span className="num text-xs text-sub">v{version}</span>
          <CloseButton onClose={onClose} />
        </span>
      </div>
      <span className="label text-sub">Theme</span>
      <ThemePicker current={theme} compact />
      <span className="label text-sub">Menu side</span>
      <SidePicker current={side} compact />
      <div className="flex flex-col">
        {links.map((l) => (
          <Link key={l.href} href={l.href} onClick={onClose} className="min-h-11 flex items-center text-sm border-b border-white/8">
            {l.label}
          </Link>
        ))}
        <Link href="/settings" onClick={onClose} className="min-h-11 flex items-center text-sm font-semibold text-accent">
          All settings →
        </Link>
      </div>
      <div className="mt-auto">
        <SignOutButton className="text-sm text-sub underline underline-offset-4 min-h-11" />
      </div>
    </Body>
  );
}
