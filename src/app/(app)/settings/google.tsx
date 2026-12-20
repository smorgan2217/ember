"use client";

import { useState, useTransition } from "react";
import { disconnectGoogle } from "../calendar-actions";
import { timeLabelFull } from "@/lib/calendar/types";

export type GoogleInfo = { email: string; lastSyncedAt: string | null; failCount: number; lastError: string | null } | null;

const RESULT: Record<string, { text: string; good?: boolean }> = {
  connected: { text: "Google is connected. Your Life calendar is ready.", good: true },
  cancelled: { text: "Google wasn't connected (the sign-in was cancelled)." },
  expired: { text: "That sign-in took too long or started in another browser. Try Connect Google again." },
  "no-calendar": { text: "Google was connected without calendar access. Try again and leave the calendar box ticked." },
  failed: { text: "Google didn't finish connecting. Try again in a minute." },
  "not-set-up": { text: "Google isn't set up for Ember yet (the Google Cloud steps and Vercel settings)." },
};

/** The Life calendar's Google connection, at the top of Settings > Calendars. */
export function GoogleRow({ info, result, preview = false }: { info: GoogleInfo; result?: string; preview?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const note = result ? RESULT[result] : undefined;

  return (
    <div className={`rounded-2xl border p-3 flex flex-col gap-2 ${info && info.failCount >= 2 ? "border-[var(--amber-line)] bg-[var(--amber-bg)]" : "border-line"} ${pending ? "opacity-70" : ""}`}>
      {note && (
        <p role="status" className={`text-sm ${note.good ? "text-[var(--green)]" : ""}`}>
          {note.text}
        </p>
      )}
      <div className="flex items-center gap-3 min-h-11">
        <span aria-hidden="true" className="w-3 h-3 rounded-full shrink-0 bg-accent" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">Life calendar</div>
          <div className={`text-xs text-sub ${info ? "truncate" : ""}`}>
            {info
              ? `Google · ${info.email || "connected"}${info.lastSyncedAt ? ` · updated ${timeLabelFull(info.lastSyncedAt)}` : ""}`
              : "Your own events, kept in a calendar called Life in your Google account."}
          </div>
        </div>
      </div>
      {!info && (
        <>
          <p className="text-xs text-sub">Ember makes a calendar called Life there and can&apos;t see your other calendars.</p>
          <a href={preview ? "#" : "/api/google/start"} className="btn-accent self-start min-h-11 inline-flex items-center">
            Connect Google
          </a>
        </>
      )}
      {info && info.failCount >= 2 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>{info.lastError ?? "Ember couldn't reach the Life calendar lately."}</span>
          <a href={preview ? "#" : "/api/google/start"} className="btn-quiet shrink-0">
            Connect again
          </a>
        </div>
      )}
      {info &&
        (confirming ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="flex-1 min-w-[180px]">Disconnect Google? The Life calendar and its events stay in Google; Ember stops showing them.</span>
            <button type="button" className="btn-quiet" onClick={() => setConfirming(false)}>
              Keep
            </button>
            <button
              type="button"
              className="btn-quiet text-danger"
              onClick={() =>
                start(async () => {
                  if (preview) return;
                  setError(null);
                  const r = await disconnectGoogle().catch(() => ({ ok: false as const, error: "That didn't finish. Try again." }));
                  if (!r.ok) setError(r.error);
                })
              }
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button type="button" className="btn-quiet text-sm self-start" onClick={() => setConfirming(true)}>
            Disconnect
          </button>
        ))}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
