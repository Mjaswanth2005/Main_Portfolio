"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useInViewport } from "@/components/shell/ScrambleText";

const STROKES = [
  {
    order: 0,
    d: "M42 46C62 34 86 24 100 22C84 48 64 98 46 130C34 148 14 146 16 128C18 112 46 98 78 90",
    strokeWidth: 4,
  },
  {
    order: 1,
    d: "M102 74C92 70 80 80 82 90C84 98 98 88 104 74C102 86 106 90 116 80C122 74 128 64 126 68C124 74 134 80 130 86C126 92 116 88 122 82C130 76 138 66 142 74C144 82 150 80 156 64C158 76 164 78 172 58C176 68 184 68 192 56C184 54 176 64 178 72C180 78 192 68 196 56C194 68 198 70 206 58C204 66 206 66 212 56C216 50 222 50 224 62C226 68 236 56 246 36C252 24 256 14 254 16C248 34 242 54 248 60C254 64 268 42 278 18C284 6 286 4 282 10C274 28 268 48 266 56C272 44 282 38 288 46C292 52 296 50 310 34",
    strokeWidth: 4,
  },
  {
    order: 2,
    d: "M236 30C248 26 262 22 274 20",
    strokeWidth: 4,
  },
];

export function SvgSignature({ className }: { className?: string }) {
  const pathRefs = useRef<Array<SVGPathElement | null>>([]);
  const ordered = useMemo(
    () => [...STROKES].sort((a, b) => a.order - b.order),
    []
  );
  const { ref, hasEnteredViewport } = useInViewport({
    once: false,
    threshold: 0.15,
    rootMargin: "0px 0px -8% 0px",
  });

  useLayoutEffect(() => {
    let delay = 0.5;
    for (const el of pathRefs.current) {
      if (!el) continue;
      const len = el.getTotalLength();
      const dur = len / 720;
      el.style.setProperty("--path-len", String(len));
      el.style.setProperty("--path-dur", `${dur}s`);
      el.style.setProperty("--path-delay", `${delay}s`);
      el.style.strokeDasharray = `${len}`;
      el.style.strokeDashoffset = `${len}`;
      delay += dur + 0.03;
    }
  }, [ordered]);

  return (
    <>
      <style>{`
        .svg-sign__path {
          opacity: 0;
          fill: none;
          stroke-linecap: butt;
        }
        .svg-sign.is-drawing .svg-sign__path {
          animation:
            svg-sign-show 0s linear var(--path-delay) forwards,
            svg-sign-draw var(--path-dur) cubic-bezier(0.65, 0, 0.35, 1) var(--path-delay) forwards;
        }
        @keyframes svg-sign-draw {
          to { stroke-dashoffset: 0; }
        }
        @keyframes svg-sign-show {
          to { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .svg-sign.is-drawing .svg-sign__path {
            animation: none;
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }
      `}</style>
      <svg
        ref={ref}
        viewBox="0 0 320 154"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`svg-sign${hasEnteredViewport ? " is-drawing" : ""}${className ? ` ${className}` : ""}`}
        aria-hidden="true"
      >
        {ordered.map((s, idx) => (
          <path
            key={s.order}
            ref={(el) => {
              pathRefs.current[idx] = el;
            }}
            className="svg-sign__path"
            d={s.d}
            stroke="#C0FE04"
            strokeWidth={s.strokeWidth}
            fill="none"
          />
        ))}
      </svg>
    </>
  );
}
