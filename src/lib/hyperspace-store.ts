"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useIsMobile } from "@/lib/viewport-store";

let dampedScaleT = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export const hyperspaceStore = {
  getSnapshot: () => dampedScaleT,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  setDampedScaleT: (val: number) => {
    const clamped = Math.min(1, Math.max(0, val));
    if (Math.abs(clamped - dampedScaleT) > 0.001) {
      dampedScaleT = clamped;
      notify();
    }
  },
  reset: () => {
    if (dampedScaleT !== 0) {
      dampedScaleT = 0;
      notify();
    }
  },
};

export const HYPERSPACE_TRANSITION_CLASS =
  "transition-colors duration-300 ease-out motion-reduce:transition-none";

function compareValue(mode: "gte" | "lte", val: number, threshold: number): boolean {
  return mode === "gte" ? val >= threshold : val <= threshold;
}

export function useHyperspaceThreshold(
  threshold = 0.5,
  options?: { mode?: "gte" | "lte"; getServerSnapshot?: () => boolean }
): boolean {
  const mode = options?.mode ?? "gte";
  const serverSnap =
    options?.getServerSnapshot ?? (() => compareValue(mode, 0, threshold));

  return useSyncExternalStore(
    useCallback(
      (onChange) => {
        let prev = compareValue(mode, hyperspaceStore.getSnapshot(), threshold);
        return hyperspaceStore.subscribe(() => {
          const next = compareValue(
            mode,
            hyperspaceStore.getSnapshot(),
            threshold
          );
          if (next !== prev) {
            prev = next;
            onChange();
          }
        });
      },
      [mode, threshold]
    ),
    () => compareValue(mode, hyperspaceStore.getSnapshot(), threshold),
    serverSnap
  );
}

export function isHyperspaceActiveNow(threshold = 0.5): boolean {
  return hyperspaceStore.getSnapshot() >= threshold;
}

export { useIsMobile };
