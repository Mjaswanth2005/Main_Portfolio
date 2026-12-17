"use client";

import type { RefObject } from "react";
import * as THREE from "three";
import { scrollController } from "@/lib/scroll-store";

export interface SectionRectInfo {
  name: string;
  ref?: RefObject<HTMLElement | null>;
  viewportX: number;
  viewportY: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const OVERLAY_THRESHOLDS = {
  solidEffect: {
    opaqueThreshold: 0.9,
    opaqueTolerance: 0,
    hysteresis: 0.9 - 0.82,
  },
  refractiveEffect: {
    opaqueThreshold: 0.99,
    opaqueTolerance: 0.005,
    hysteresis: 0.02,
  },
};

let overlayProgress = 0;

export function getOverlayProgress(): number {
  return overlayProgress;
}

export function setOverlayProgress(val: number): void {
  overlayProgress = val;
}

export function normalizeOverlay01(val?: number): number {
  if (val === undefined) return 0;
  return Math.min(1, Math.max(0, val > 1 ? val / 100 : val));
}

export function hysteresisCheck(
  current: boolean,
  progress: number,
  cfg?: { opaqueThreshold?: number; opaqueTolerance?: number; hysteresis?: number }
): boolean {
  const th = Math.min(1, Math.max(0, cfg?.opaqueThreshold ?? 0.99));
  const tol = Math.min(1, Math.max(0, cfg?.opaqueTolerance ?? 0.005));
  const hys = Math.min(1, Math.max(0, cfg?.hysteresis ?? 0.02));
  const enter = Math.min(1, Math.max(0, th - tol));
  const exit = Math.min(1, Math.max(0, enter - hys));
  const val = normalizeOverlay01(progress);
  if (!current && val >= enter) return true;
  if (current && val <= exit) return false;
  return current;
}

export function frameSkipDivisor(progress: number, isMobile: boolean): number {
  if (isMobile) return 3;
  const val = normalizeOverlay01(progress);
  if (val > 0.75) return 4;
  if (val > 0.5) return 2;
  return 1;
}

let frameCached = false;
const sectionCache = new Map<string, { topDocY: number; height: number }>();

export function beginSectionLayoutFrame(): void {
  sectionCache.clear();
  frameCached = true;
}

export function findSection(
  sections: SectionRectInfo[] | undefined,
  name: string
): SectionRectInfo | null {
  return sections?.find((s) => s.name === name) ?? null;
}

export function readSectionContentLayout(section: SectionRectInfo): {
  topDocY: number;
  height: number;
} {
  const key = section.name;
  if (key && frameCached) {
    const cached = sectionCache.get(key);
    if (cached) return cached;
  }
  const el = section.ref?.current;
  if (!el) {
    const fallback = { topDocY: section.y, height: section.height };
    if (key && frameCached) sectionCache.set(key, fallback);
    return fallback;
  }
  const rect = el.getBoundingClientRect();
  const container = scrollController.getContainerEl();
  const res = container
    ? {
        topDocY:
          rect.top -
          container.getBoundingClientRect().top +
          scrollController.getScrollTopPx(),
        height: rect.height,
      }
    : {
        topDocY: rect.top + scrollController.getScrollTopPx(),
        height: rect.height,
      };
  if (key && frameCached) sectionCache.set(key, res);
  return res;
}

export function getSectionContentCenterDocY(section: SectionRectInfo): number {
  const { topDocY, height } = readSectionContentLayout(section);
  return topDocY + 0.5 * height;
}

export function isSectionInViewport(
  section: SectionRectInfo,
  scrollTopPx: number,
  viewportHeightPx: number
): boolean {
  const { topDocY, height } = readSectionContentLayout(section);
  const rel = topDocY - scrollTopPx;
  return rel + height > 0 && rel < viewportHeightPx;
}

export function anySectionInViewport(
  sections: SectionRectInfo[] | undefined,
  names?: string[]
): boolean {
  if (!sections || !names || names.length === 0) return true;
  const vh = scrollController.getViewportHeightPx();
  const top = scrollController.getScrollTopPx();
  for (const name of names) {
    const sec = findSection(sections, name);
    if (sec && isSectionInViewport(sec, top, vh)) return true;
  }
  return false;
}

export function scrollSyncedWorldYFromAnchorDocY({
  anchorDocY,
  scrollTopPx,
  viewportHeightPx,
  viewportWorldHeight,
  anchorOffsetPx = 0,
  scrollSyncFactor = 1,
}: {
  anchorDocY: number;
  scrollTopPx: number;
  viewportHeightPx: number;
  viewportWorldHeight: number;
  anchorOffsetPx?: number;
  scrollSyncFactor?: number;
}): number {
  const vh = Math.max(1, viewportHeightPx || 1);
  return (
    (0.5 - (anchorDocY + anchorOffsetPx) / vh) * viewportWorldHeight +
    (scrollTopPx / vh) * viewportWorldHeight * scrollSyncFactor
  );
}

export function centerGeometry(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return;
  const cx = (box.min.x + box.max.x) / 2;
  const cy = (box.min.y + box.max.y) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  if (Math.abs(cx) + Math.abs(cy) + Math.abs(cz) >= 1e-8) {
    geometry.translate(-cx, -cy, -cz);
    geometry.computeBoundingSphere();
  }
}

export function createPointerLightTracker() {
  const defX = 4;
  const defY = 9;
  const radius = Math.hypot(defX, defY);
  const defaultAngle = Math.atan2(defY, defX);
  let targetAngle = defaultAngle;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const pos = new THREE.Vector2(defX, defY);
  let currentAngle = defaultAngle;

  const get = () => ({ x: pos.x, y: pos.y });

  return {
    update: ({
      uv,
      inside,
      camera,
      delta,
    }: {
      uv: { x: number; y: number };
      inside: boolean;
      camera: THREE.Camera;
      delta: number;
    }) => {
      ndc.set(2 * uv.x - 1, 2 * uv.y - 1);
      raycaster.setFromCamera(ndc, camera);
      const hitPoint = raycaster.ray.intersectPlane(plane, hit);
      const valid = hitPoint !== null;
      if (valid && hitPoint) hit.copy(hitPoint);
      const active = inside && valid;
      const lx = -hit.x;
      const ly = -hit.y;
      if (active && lx * lx + ly * ly > 1e-6) {
        targetAngle = Math.atan2(ly, lx);
      }
      const nextTarget = active ? targetAngle : defaultAngle;
      const diff = Math.atan2(
        Math.sin(nextTarget - currentAngle),
        Math.cos(nextTarget - currentAngle)
      );
      currentAngle += diff * (1 - Math.exp(-6 * delta));
      pos.x = radius * Math.cos(currentAngle);
      pos.y = radius * Math.sin(currentAngle);
      return get();
    },
    get,
  };
}

export function useReducedMotionPref(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
