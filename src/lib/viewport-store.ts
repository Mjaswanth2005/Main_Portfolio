"use client";

import { useSyncExternalStore } from "react";

export interface ViewportSnapshot {
  width: number;
  height: number;
  visualViewportHeight: number;
  dpr: number;
  orientation: "landscape" | "portrait";
}

const SERVER_SNAPSHOT: ViewportSnapshot = {
  width: 1,
  height: 1,
  visualViewportHeight: 1,
  dpr: 1,
  orientation: "portrait",
};

let currentSnapshot: ViewportSnapshot = SERVER_SNAPSHOT;
let listening = false;
let cleanupListener: (() => void) | null = null;
const listeners = new Set<() => void>();

function measure(): void {
  const width = Math.max(1, window.innerWidth || 1);
  const height = Math.max(1, window.innerHeight || 1);
  const visualViewportHeight = Math.max(
    1,
    window.visualViewport?.height ?? height
  );
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const orientation: "landscape" | "portrait" =
    width >= height ? "landscape" : "portrait";

  if (
    width !== currentSnapshot.width ||
    height !== currentSnapshot.height ||
    visualViewportHeight !== currentSnapshot.visualViewportHeight ||
    dpr !== currentSnapshot.dpr ||
    orientation !== currentSnapshot.orientation
  ) {
    currentSnapshot = { width, height, visualViewportHeight, dpr, orientation };
    for (const listener of listeners) {
      listener();
    }
  }
}

export function subscribeViewport(listener: () => void): () => void {
  listeners.add(listener);
  if (!listening && typeof window !== "undefined") {
    listening = true;
    const onResize = () => measure();
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    const vv = window.visualViewport;
    vv?.addEventListener("resize", onResize, { passive: true });
    measure();
    cleanupListener = () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      vv?.removeEventListener("resize", onResize);
      cleanupListener = null;
      listening = false;
    };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      cleanupListener?.();
    }
  };
}

export function getViewportSnapshot(): ViewportSnapshot {
  return currentSnapshot;
}

export function getServerViewportSnapshot(): ViewportSnapshot {
  return SERVER_SNAPSHOT;
}

export function useViewport(): ViewportSnapshot {
  return useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getServerViewportSnapshot
  );
}

export function useIsMobile(): boolean {
  return useViewport().width < 1024;
}
