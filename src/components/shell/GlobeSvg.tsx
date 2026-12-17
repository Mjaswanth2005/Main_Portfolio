"use client";

import { useEffect, useState } from "react";
import { useInViewport } from "@/components/shell/ScrambleText";
import { usePathname } from "next/navigation";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";

const MERIDIAN_PATH = "M24 23C11.8497 23 2 18.0751 2 12C2 5.92487 11.8497 1 24 1";
const STROKE_PROPS = {
  stroke: "currentColor",
  strokeWidth: 1,
  vectorEffect: "non-scaling-stroke" as const,
};

export function useHeroBlocking(): boolean {
  const pathname = usePathname();
  const { readyToLoadHeavy } = useRouteTransitionController();
  return pathname === "/" && !readyToLoadHeavy;
}

export function GlobeSvg({ className }: { className?: string }) {
  const { ref, hasEnteredViewport } = useInViewport({ threshold: 0.1 });
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={
        reducedMotion
          ? undefined
          : {
              opacity: hasEnteredViewport ? 1 : 0,
              transitionProperty: "opacity",
              transitionDuration: "300ms",
              transitionTimingFunction: "ease",
              transitionDelay: hasEnteredViewport ? "600ms" : "0ms",
              willChange: "opacity",
            }
      }
    >
      <svg
        width="48"
        height="24"
        viewBox="0 0 48 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <ellipse {...STROKE_PROPS} cx="24" cy="12" rx="22" ry="11" />
        <path {...STROKE_PROPS} d="M2 12H46" />
        {reducedMotion || !hasEnteredViewport ? (
          <path {...STROKE_PROPS} d={MERIDIAN_PATH} />
        ) : (
          Array.from({ length: 6 }, (_, i) => (
            <g key={`m-${i}`} transform="translate(24 12)">
              <g>
                <animateTransform
                  attributeName="transform"
                  type="scale"
                  dur="2600ms"
                  repeatCount="indefinite"
                  values="1 1;-1 1"
                  keyTimes="0;1"
                  calcMode="spline"
                  keySplines="0.42 0 0.58 1"
                  begin={`-${(2600 * i) / 6}ms`}
                />
                <path
                  {...STROKE_PROPS}
                  d={MERIDIAN_PATH}
                  transform="translate(-24 -12)"
                />
              </g>
            </g>
          ))
        )}
      </svg>
    </div>
  );
}
