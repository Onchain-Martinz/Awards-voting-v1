"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Lightweight "feels live" refresher: periodically re-fetches the current
 * server-rendered route via router.refresh() — no websockets or external
 * realtime service. Only ticks while the tab is visible, and pauses entirely
 * when `enabled` is false (e.g. when the event isn't live).
 */
export function AutoRefresh({
  enabled = true,
  intervalMs = 15000,
}: {
  enabled?: boolean;
  intervalMs?: number;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(tick, intervalMs);
    // Refresh immediately when the tab is refocused after being hidden.
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, intervalMs, router]);

  return null;
}
