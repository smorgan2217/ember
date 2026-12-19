"use client";

import { useEffect } from "react";

/**
 * Stops pinch zoom on iPhone and iPad. Safari can ignore the page's "no zoom" setting, so its
 * pinch gesture is cancelled here too. Double-tap zoom is off through `touch-action` in the styles.
 */
export function NoZoom() {
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", stop, { passive: false });
    document.addEventListener("gesturechange", stop, { passive: false });
    const pinch = (e: TouchEvent) => e.touches.length > 1 && e.preventDefault();
    document.addEventListener("touchmove", pinch, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
      document.removeEventListener("touchmove", pinch);
    };
  }, []);
  return null;
}
