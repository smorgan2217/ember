"use client";

import { useState } from "react";
import { OUTBOX_PREFIX } from "@/lib/day-data/taps";
import { DRAFT_PREFIX } from "@/lib/reviews";

/** Taps still waiting in this browser, for any account. */
function waitingTaps(): number {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(OUTBOX_PREFIX)) continue;
      const v = JSON.parse(localStorage.getItem(k) ?? "[]");
      if (Array.isArray(v)) n += v.length;
    }
  } catch {
    /* no storage */
  }
  return n;
}

function clearTaps() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(OUTBOX_PREFIX) || k?.startsWith(DRAFT_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* no storage */
  }
}

/** Deletes the pages and files the Home Screen app kept on this device. */
function clearPageCopies() {
  try {
    navigator.serviceWorker?.controller?.postMessage("clear");
    void caches?.keys().then((keys) => keys.filter((k) => k.startsWith("ember-")).forEach((k) => void caches.delete(k)));
  } catch {
    /* no service worker */
  }
}

/**
 * Sign out. Waiting taps can hold personal text (gratitude, notes), so they are cleared from this
 * browser on sign-out; if any haven't been sent yet, it asks first, in place.
 */
export function SignOutButton({ className = "btn-quiet" }: { className?: string }) {
  const [warn, setWarn] = useState(0);
  return (
    <form
      action="/auth/sign-out"
      method="post"
      onSubmit={(e) => {
        const n = waitingTaps();
        if (n && !warn) {
          e.preventDefault();
          setWarn(n);
          return;
        }
        clearTaps();
        clearPageCopies();
      }}
      className="flex flex-col gap-2"
    >
      {warn > 0 && (
        <p role="alert" className="text-sm">
          {warn === 1 ? "1 tap hasn't" : `${warn} taps haven't`} been sent yet and will be lost. Sign out anyway?
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className={className}>
          {warn ? "Sign out anyway" : "Sign out"}
        </button>
        {warn > 0 && (
          <button type="button" className="btn-quiet" onClick={() => setWarn(0)}>
            Stay signed in
          </button>
        )}
      </div>
    </form>
  );
}
