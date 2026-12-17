"use client";

import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { useInViewport } from "@/components/shell/ScrambleText";
import { HYPERSPACE_TRANSITION_CLASS, useHyperspaceThreshold } from "@/lib/hyperspace-store";
import { useViewport } from "@/lib/viewport-store";
import { getLenisMetricsSnapshot, scrollController, subscribeLenisMetrics } from "@/lib/scroll-store";
import type { SectionRectInfo } from "@/components/home/scene-helpers";

const RING_CFG = {
  enterSpan: 300,
  exitSpan: 345,
  cycleDist: 300,
  totalDist: 600 + 345,
};

const RING_RADII = (() => {
  const arr = new Float32Array(301);
  for (let i = 0; i <= 300; i++) {
    const d = i - 150;
    const sq = 22500 - d * d;
    arr[i] = sq > 0 ? Math.sqrt(sq) : 0;
  }
  return arr;
})();

const SEEN_Y = new Float32Array(7);
const RING_SLOTS = [0, 1, 2, 3, 4, 5, 6];

const HyperspaceEllipseRings = memo(function HyperspaceEllipseRings({
  progress01,
  size = 344,
  className = "",
}: {
  progress01: number;
  size?: number;
  className?: string;
}) {
  const clipId = useId().replace(/:/g, "");
  const ellipseRefs = useRef<Array<SVGEllipseElement | null>>([]);

  useLayoutEffect(() => {
    const clamped = Math.min(1, Math.max(0, progress01));
    const dist = clamped * RING_CFG.totalDist;
    let phase = 0;
    let localDist = dist;
    if (dist > RING_CFG.enterSpan) {
      if (dist <= RING_CFG.enterSpan + RING_CFG.cycleDist) {
        phase = 1;
        localDist = dist - RING_CFG.enterSpan;
      } else {
        phase = 2;
        localDist = dist - RING_CFG.enterSpan - RING_CFG.cycleDist;
      }
    }

    const headIdx = phase === 0 ? Math.floor(localDist / 50) : 0;
    let uniqueCount = 0;

    for (let i = 0; i < 7; i++) {
      const el = ellipseRefs.current[i];
      if (!el) continue;

      let pos = 0;
      let active = false;
      if (phase === 0) {
        if (localDist >= 50 * i) {
          pos = localDist - (Math.min(headIdx, 6) - i) * 50;
          active = pos > 0 && pos < 300;
        }
      } else if (phase === 1) {
        pos = (((localDist + 50 * i) % 300) + 300) % 300;
        active = pos > 0 && pos < 300;
      } else {
        pos = localDist + 50 * i;
        active = pos > 0 && pos < 300;
      }

      if (!active) {
        el.style.visibility = "hidden";
        continue;
      }

      let rx = 0;
      if (pos > 0 && pos < 300) {
        const idx = pos | 0;
        const frac = pos - idx;
        rx =
          frac <= 0
            ? RING_RADII[idx]
            : RING_RADII[idx] + (RING_RADII[idx + 1] - RING_RADII[idx]) * frac;
      }

      if (rx <= 0) {
        el.style.visibility = "hidden";
        continue;
      }

      let duplicate = false;
      for (let k = 0; k < uniqueCount; k++) {
        if (Math.abs(SEEN_Y[k] - pos) < 0.5) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) {
        el.style.visibility = "hidden";
        continue;
      }
      SEEN_Y[uniqueCount] = pos;
      uniqueCount += 1;

      el.style.visibility = "visible";
      el.cx.baseVal.value = 172;
      el.cy.baseVal.value = 22 + pos;
      el.rx.baseVal.value = rx;
      el.ry.baseVal.value = 0.1 * rx;
    }
  }, [progress01]);

  return (
    <div
      className={`pointer-events-none absolute top-1/2 left-1/2 z-0 size-(--sar-size) -translate-x-1/2 -translate-y-1/2 overflow-hidden contain-[layout_paint_style] ${className}`}
      style={{ "--sar-size": `${size}px` } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 344 344"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-full"
        shapeRendering="geometricPrecision"
      >
        <defs>
          <clipPath id={clipId}>
            <polygon points="20,22 324,22 324,322 20,322" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {RING_SLOTS.map((slot) => (
            <ellipse
              key={slot}
              ref={(el) => {
                ellipseRefs.current[slot] = el;
              }}
              visibility="hidden"
              stroke="#C0FE04"
              strokeOpacity={1}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      </svg>
    </div>
  );
});

const delayCache = new Map<string, number[]>();

function computeCharDelays(
  text: string,
  len: number,
  spreadMs: number,
  salt?: string
): number[] {
  const key = `${text}\0${len}\0${spreadMs}\0${salt ?? ""}`;
  const cached = delayCache.get(key);
  if (cached) return cached;

  let hash = 0x811c9dc5;
  const seedStr = salt ? `${text}\0${salt}` : text;
  for (let i = 0; i < seedStr.length; i++) {
    hash = Math.imul(hash ^ seedStr.charCodeAt(i), 0x1000193);
  }
  let state = hash >>> 0;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), 61 | t))) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };

  const arr =
    len <= 0
      ? []
      : len === 1
      ? [0]
      : Array.from({ length: len }, (_, i) => {
          const base = (i / (len - 1)) * spreadMs * 0.7;
          const jitter = nextRand() * spreadMs * 0.35;
          return Math.min(spreadMs, base + jitter);
        });
  delayCache.set(key, arr);
  return arr;
}

const HyperSpaceStaggerText = memo(function HyperSpaceStaggerText({
  text,
  className,
  durationSec = 0.23,
  staggerSpreadMs = 290,
  groupDelayMs = 0,
  play = true,
}: {
  text: string;
  className?: string;
  durationSec?: number;
  staggerSpreadMs?: number;
  groupDelayMs?: number;
  play?: boolean;
}) {
  const chars = useMemo(() => Array.from(text), [text]);
  const [inDelays, outDelays] = useMemo(
    () => [
      computeCharDelays(text, chars.length, staggerSpreadMs),
      computeCharDelays(text, chars.length, staggerSpreadMs, "out"),
    ],
    [chars.length, staggerSpreadMs, text]
  );
  const playedOnceRef = useRef(false);

  useEffect(() => {
    if (play) playedOnceRef.current = true;
  }, [play]);

  if (!play && !playedOnceRef.current) {
    return (
      <span className={className} style={{ opacity: 0 }}>
        {text}
      </span>
    );
  }

  return (
    <span className={className}>
      {chars.map((ch, idx) => {
        const delaySec = ((play ? inDelays : outDelays)[idx] + groupDelayMs) / 1000;
        return (
          <span
            key={`${idx}-${ch}`}
            className="hsst-char"
            style={{
              opacity: play ? 0 : 1,
              animationName: play ? "hsstFadeIn" : "hsstFadeOut",
              animationDuration: `${durationSec}s`,
              animationDelay: `${delaySec}s`,
              animationTimingFunction: "linear",
              animationFillMode: "forwards",
            }}
          >
            {ch === " " ? "\u00A0" : ch}
          </span>
        );
      })}
    </span>
  );
});
HyperSpaceStaggerText.displayName = "HyperSpaceStaggerText";

const STAGES = [
  { range: [0, 1] as const, stage: "seg0-primary" as const },
  { range: [2, 3] as const, stage: "seg0-secondary" as const },
  { range: [4, 5] as const, stage: "seg1" as const },
  { range: [6, 7] as const, stage: "end" as const },
];

type HyperStage = (typeof STAGES)[number]["stage"];

const PRIMARY_LINES = ["Innovate", "with", "purpose"];
const SECONDARY_LINES = ["Innovate", "with a", "human touch"];
const END_LINES = ["FUTURE-FIRST", "ALWAYS"];

function resolveStage(idx: number): HyperStage | null {
  for (const s of STAGES) {
    if (idx >= s.range[0] && idx <= s.range[1]) return s.stage;
  }
  return null;
}

function getSliceHeight(sec: SectionRectInfo | undefined, vh: number): number {
  const h = sec ? sec.height / 8 : 0;
  return h > 1 ? h : Math.max(1, vh || scrollController.getViewportHeightPx());
}

function useLiveScrollTop(): number {
  const [top, setTop] = useState(0);
  useEffect(() => {
    setTop(getLenisMetricsSnapshot().scrollTop);
    return subscribeLenisMetrics(() => {
      setTop(getLenisMetricsSnapshot().scrollTop);
    });
  }, []);
  return top;
}

export function HyperSpaceSection({
  hyperSection,
  sectionRef,
}: {
  hyperSection?: SectionRectInfo;
  sectionRef: RefObject<HTMLDivElement | null>;
}) {
  const { height: vh } = useViewport();
  const scrollTop = useLiveScrollTop();
  const [, setOriTick] = useState(0);
  const secRef = useRef(hyperSection);
  secRef.current = hyperSection;

  const [stage, setStage] = useState<HyperStage | null>(() => resolveStage(0));
  const [seg0Reveal, setSeg0Reveal] = useState(false);
  const [staggerGen, setStaggerGen] = useState(0);
  const stageRef = useRef<HyperStage | null>(resolveStage(0));
  const revealRef = useRef(false);
  const enteredSeg0Ref = useRef<boolean | null>(null);

  useEffect(() => {
    const bump = () => setOriTick((v) => v + 1);
    window.addEventListener("orientationchange", bump, { passive: true });
    return () => window.removeEventListener("orientationchange", bump);
  }, []);

  useEffect(() => {
    const sec = secRef.current;
    if (!sec) return;
    const sliceH = getSliceHeight(sec, vh);
    const relY = scrollTop - sec.y;
    const idx = Math.min(7, Math.max(0, Math.floor(Math.max(0, relY) / sliceH)));
    const nextStage = resolveStage(idx);
    if (nextStage !== stageRef.current) {
      stageRef.current = nextStage;
      setStage(nextStage);
    }

    if (nextStage !== "seg0-primary" && nextStage !== "seg0-secondary") {
      enteredSeg0Ref.current = null;
      if (revealRef.current) {
        revealRef.current = false;
        setSeg0Reveal(false);
      }
      return;
    }

    const insideSeg0 = relY >= -(0.2 * sliceH);
    if (enteredSeg0Ref.current === null) {
      enteredSeg0Ref.current = insideSeg0;
      if (insideSeg0) {
        revealRef.current = true;
        setSeg0Reveal(true);
        setStaggerGen((g) => g + 1);
      }
      return;
    }
    if (insideSeg0 !== enteredSeg0Ref.current) {
      enteredSeg0Ref.current = insideSeg0;
      if (insideSeg0) {
        revealRef.current = true;
        setSeg0Reveal(true);
        setStaggerGen((g) => g + 1);
      } else {
        revealRef.current = false;
        setSeg0Reveal(false);
      }
    }
  }, [hyperSection?.y, hyperSection?.height, scrollTop, vh]);

  const stageScrollProgress01 = useMemo(() => {
    if (!hyperSection || !stage) return 0;
    const def = STAGES.find((s) => s.stage === stage);
    if (!def) return 0;
    const sliceH = getSliceHeight(hyperSection, vh);
    const relY = scrollTop - hyperSection.y;
    const startY = def.range[0] * sliceH;
    const endY = (def.range[1] + 1) * sliceH;
    return Math.min(1, Math.max(0, (relY - startY) / Math.max(1, endY - startY)));
  }, [hyperSection, stage, vh, scrollTop]);

  const whiteText = useHyperspaceThreshold();

  return (
    <div
      ref={sectionRef}
      className={`relative ${HYPERSPACE_TRANSITION_CLASS} ${whiteText ? "text-white" : "text-l1"}`}
      style={{ height: `${8 * vh}px` }}
    >
      <div
        className="top-0 sticky grid grid-cols-12 grid-rows-6 px-4 lg:px-14 py-18 lg:py-24 w-full"
        style={{ minHeight: `${vh}px` }}
      >
        {(stage === "seg0-primary" || stage === "seg0-secondary") && (
          <div
            className="flex flex-col justify-center items-center col-span-12 row-span-6 font-bold text-[7.2svw] lg:text-[6.8svw] uppercase leading-none"
            style={{ fontVariationSettings: '"wdth" 120' }}
          >
            {(stage === "seg0-primary" ? PRIMARY_LINES : SECONDARY_LINES).map(
              (line, i) => (
                <HyperSpaceStaggerText
                  key={
                    i === 0
                      ? `${staggerGen}-${stage}-stable-${i}`
                      : `${staggerGen}-${stage}-${i}`
                  }
                  text={line}
                  play={seg0Reveal}
                  groupDelayMs={100 * i}
                />
              )
            )}
          </div>
        )}

        {stage === "seg1" && (
          <>
            <HyperspaceEllipseRings progress01={stageScrollProgress01} />
            <div className="col-span-8 lg:col-span-4 col-start-1 lg:col-start-7 row-start-2 p-2 font-medium text-[5.6svw] lg:text-3xl leading-tight">
              <HyperSpaceStaggerText text="Cloud infrastructure," />
              <br />
              <HyperSpaceStaggerText text="automated by design." />
            </div>
            <div className="col-span-8 lg:col-span-4 col-start-5 lg:col-start-9 row-start-3 p-2 font-medium text-[5.6svw] lg:text-3xl leading-tight">
              <HyperSpaceStaggerText text="Agentic LLM pipelines," />
              <br />
              <HyperSpaceStaggerText text="built for production." />
            </div>
            <div className="col-span-8 lg:col-span-4 col-start-1 lg:col-start-2 row-start-4 p-2 font-medium text-[5.6svw] lg:text-3xl leading-tight">
              <HyperSpaceStaggerText text="Zero-trust DevSecOps." />
              <br />
              <HyperSpaceStaggerText text="Blue-Green reliability." />
            </div>
            <div className="col-span-8 lg:col-span-4 col-start-5 lg:col-start-4 row-start-5 p-2 font-medium text-[5.6svw] lg:text-3xl leading-tight">
              <HyperSpaceStaggerText text="Data, CV & Systems." />
              <br />
              <HyperSpaceStaggerText text="Class of 2027." />
            </div>
          </>
        )}

        {stage === "end" && <HyperSpaceEndStage />}
      </div>
    </div>
  );
}

function HyperSpaceEndStage() {
  const { ref, hasEnteredViewport } = useInViewport({
    threshold: 0.35,
    once: false,
  });
  return (
    <div
      ref={ref}
      className="flex flex-col justify-center items-center col-span-12 row-span-6 font-bold text-[7.2svw] lg:text-[6.8svw] uppercase leading-none"
      style={{ fontVariationSettings: '"wdth" 120' }}
    >
      {END_LINES.map((line, idx) => (
        <HyperSpaceStaggerText
          key={idx}
          text={line}
          play={hasEnteredViewport}
          groupDelayMs={100 * idx}
        />
      ))}
    </div>
  );
}
