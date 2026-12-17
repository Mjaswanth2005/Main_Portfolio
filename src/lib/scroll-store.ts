"use client";

import { useEffect, useRef, useState } from "react";
import type Lenis from "lenis";
import {
  getViewportSnapshot,
  subscribeViewport,
} from "@/lib/viewport-store";

export interface LenisMetricsSnapshot {
  scrollTop: number;
  limit: number;
  progress: number;
  velocity: number;
  direction: number;
  viewportHeight: number;
}

const metricsListeners = new Set<() => void>();
let activeLenis: Lenis | null = null;
let unsubscribeLenis: (() => void) | null = null;
let unsubscribeVp: (() => void) | null = null;

let metricsSnapshot: LenisMetricsSnapshot = {
  scrollTop: 0,
  limit: 1,
  progress: 0,
  velocity: 0,
  direction: 0,
  viewportHeight: 1,
};

function getViewportH(): number {
  const vp = getViewportSnapshot();
  if (vp.height > 1) return vp.height;
  return typeof window !== "undefined"
    ? Math.max(1, window.innerHeight || 1)
    : 1;
}

function notifyMetrics(): void {
  for (const l of metricsListeners) l();
}

function finiteOr(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function updateMetrics(instance?: Lenis, viewportOnly = false): void {
  const scrollTop = viewportOnly
    ? metricsSnapshot.scrollTop
    : finiteOr(instance?.scroll, activeLenis?.scroll ?? metricsSnapshot.scrollTop);
  const limit = Math.max(
    1,
    viewportOnly
      ? metricsSnapshot.limit
      : finiteOr(instance?.limit, activeLenis?.limit ?? metricsSnapshot.limit)
  );
  const progress = Math.min(
    1,
    Math.max(
      0,
      viewportOnly
        ? metricsSnapshot.progress
        : finiteOr(instance?.progress, scrollTop / limit)
    )
  );
  const velocity = viewportOnly
    ? metricsSnapshot.velocity
    : finiteOr(instance?.velocity, activeLenis?.velocity ?? 0);
  const direction = viewportOnly
    ? metricsSnapshot.direction
    : finiteOr(instance?.direction, activeLenis?.direction ?? 0);
  const viewportHeight = getViewportH();

  if (
    metricsSnapshot.scrollTop !== scrollTop ||
    metricsSnapshot.limit !== limit ||
    metricsSnapshot.progress !== progress ||
    metricsSnapshot.velocity !== velocity ||
    metricsSnapshot.direction !== direction ||
    metricsSnapshot.viewportHeight !== viewportHeight
  ) {
    metricsSnapshot = {
      scrollTop,
      limit,
      progress,
      velocity,
      direction,
      viewportHeight,
    };
    notifyMetrics();
  }
}

export function subscribeLenisMetrics(listener: () => void): () => void {
  metricsListeners.add(listener);
  return () => metricsListeners.delete(listener);
}

export function getLenisMetricsSnapshot(): LenisMetricsSnapshot {
  return metricsSnapshot;
}

export function bindLenisInstance(instance: Lenis | null): void {
  if (activeLenis === instance) return;
  unsubscribeLenis?.();
  unsubscribeLenis = null;
  unsubscribeVp?.();
  unsubscribeVp = null;
  activeLenis = instance;

  if (!instance) {
    metricsSnapshot = {
      ...metricsSnapshot,
      velocity: 0,
      direction: 0,
      viewportHeight: getViewportH(),
    };
    notifyMetrics();
    return;
  }

  unsubscribeVp = subscribeViewport(() => updateMetrics(undefined, true));
  const onScroll = (l: Lenis) => updateMetrics(l);
  instance.on("scroll", onScroll);
  unsubscribeLenis = () => instance.off("scroll", onScroll);
  updateMetrics();
}

let containerEl: HTMLElement | null = null;
let lenisInstance: Lenis | null = null;
const containerListeners = new Set<(el: HTMLElement | null) => void>();

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function getEdgeScrollTop(
  el: HTMLElement | null,
  edge: "top" | "bottom"
): number {
  if (edge === "top") return 0;
  if (el) return Math.max(0, el.scrollHeight - el.clientHeight);
  const docEl = document.documentElement;
  const body = document.body;
  return Math.max(
    0,
    Math.max(
      docEl?.scrollHeight ?? 0,
      body?.scrollHeight ?? 0,
      docEl?.offsetHeight ?? 0,
      body?.offsetHeight ?? 0
    ) - window.innerHeight
  );
}

export const scrollController = {
  setContainerEl: (el: HTMLElement | null) => {
    containerEl = el;
    for (const listener of containerListeners) listener(el);
  },
  setLenisInstance: (instance: Lenis | null) => {
    lenisInstance = instance;
  },
  lenisScrollTo: (
    target: number | string | HTMLElement,
    options?: { immediate?: boolean; lock?: boolean }
  ) => {
    if (lenisInstance) {
      lenisInstance.scrollTo(target, { force: true, ...options });
      return;
    }
    if (typeof target !== "number") return;
    const behavior: ScrollBehavior = options?.immediate ? "auto" : "smooth";
    if (containerEl) {
      containerEl.scrollTo({ top: target, left: 0, behavior });
    } else {
      window.scrollTo({ top: target, left: 0, behavior });
    }
  },
  getContainerEl: () => containerEl,
  subscribeContainerEl: (listener: (el: HTMLElement | null) => void) => {
    containerListeners.add(listener);
    return () => {
      containerListeners.delete(listener);
    };
  },
  useContainerEl: () => {
    const [el, setEl] = useState<HTMLElement | null>(() =>
      scrollController.getContainerEl()
    );
    useEffect(() => {
      return scrollController.subscribeContainerEl((next) => setEl(next));
    }, []);
    return el;
  },
  useScrollEdgeShortcuts: ({
    topKey = "t",
    bottomKey = "b",
    behavior = "smooth" as ScrollBehavior,
  } = {}) => {
    const heldKeyRef = useRef<string | null>(null);
    useEffect(() => {
      const top = topKey.toLowerCase();
      const bottom = bottomKey.toLowerCase();
      const onKeyDown = (e: KeyboardEvent) => {
        if (
          e.defaultPrevented ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          isEditableTarget(e.target)
        ) {
          return;
        }
        const k = e.key.toLowerCase();
        if (k !== top && k !== bottom) return;
        if (heldKeyRef.current !== k) {
          heldKeyRef.current = k;
          scrollController.scrollToEdge(
            k === top ? "top" : "bottom",
            behavior
          );
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (
          e.defaultPrevented ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey ||
          isEditableTarget(e.target)
        ) {
          return;
        }
        const k = e.key.toLowerCase();
        if (heldKeyRef.current === k) {
          heldKeyRef.current = null;
        }
      };
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      return () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
      };
    }, [behavior, bottomKey, topKey]);
  },
  getScrollTopPx: () => {
    if (lenisInstance != null) return getLenisMetricsSnapshot().scrollTop;
    if (containerEl) return containerEl.scrollTop;
    return window.scrollY ?? document.documentElement.scrollTop ?? 0;
  },
  getScrollLeftPx: () => {
    if (containerEl) return containerEl.scrollLeft;
    return window.scrollX ?? document.documentElement.scrollLeft ?? 0;
  },
  getViewportHeightPx: () => {
    if (containerEl) return Math.max(1, containerEl.clientHeight || 1);
    return Math.max(1, window.innerHeight || 1);
  },
  scrollToEdge: (edge: "top" | "bottom", behavior: ScrollBehavior = "smooth") => {
    const dest = getEdgeScrollTop(containerEl, edge);
    if (lenisInstance) {
      lenisInstance.scrollTo(dest, {
        force: true,
        immediate: behavior === "auto",
      });
    } else if (containerEl) {
      containerEl.scrollTo({ top: dest, left: 0, behavior });
    } else {
      window.scrollTo({ top: dest, left: 0, behavior });
    }
  },
  scrollToTop: (behavior: ScrollBehavior = "smooth") => {
    scrollController.scrollToEdge("top", behavior);
  },
  scrollToBottom: (behavior: ScrollBehavior = "smooth") => {
    scrollController.scrollToEdge("bottom", behavior);
  },
};

export function scrollToMdxAnchorTarget(target: HTMLElement): void {
  const container = scrollController.getContainerEl();
  if (!container) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const rect = target.getBoundingClientRect();
  const cRect = container.getBoundingClientRect();
  const top = container.scrollTop + (rect.top - cRect.top) - 96;
  scrollController.lenisScrollTo(Math.max(0, top));
}
