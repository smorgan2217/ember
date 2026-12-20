"use client";

import { useEffect } from "react";

/**
 * Turns on the local copy (public/sw.js) in the built app, and tells it whose pages these are, so
 * another person signing in on this device never sees them. Not in development or the previews.
 */
export function OfflineCopy({ userId }: { userId?: string }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !userId || !("serviceWorker" in navigator)) return;
    const version = process.env.NEXT_PUBLIC_APP_VERSION ?? "0";
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(version)}`, { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => reg.active?.postMessage({ type: "user", id: userId }))
      .catch(() => undefined);
  }, [userId]);
  return null;
}

/** On the sign-in pages: deletes any pages a previous person left on this device. */
export function ClearOfflineCopy() {
  useEffect(() => {
    try {
      navigator.serviceWorker?.controller?.postMessage("clear");
      void caches?.keys().then((keys) => keys.filter((k) => k.startsWith("ember-")).forEach((k) => void caches.delete(k)));
    } catch {
      /* no service worker */
    }
  }, []);
  return null;
}
