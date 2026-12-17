"use client";

import { useMemo } from "react";
import { useViewport } from "@/lib/viewport-store";
import { useHeroBlocking } from "@/components/shell/GlobeSvg";

const LINE_STROKE = "rgba(255, 255, 255, 0.1)";

export function GridOverlay() {
  const { width, height } = useViewport();
  const blocked = useHeroBlocking();
  const padX = width < 1024 ? 16 : 56;

  const { verticalPath, horizontalPath, crossPath } = useMemo(() => {
    const innerWidth = Math.max(0, width - 2 * padX);
    const segH = Math.max(0, height / 3 - 12);
    const y1End = segH + 24;
    const y2End = y1End + segH;
    const cols = width < 1280 ? 2 : 3;

    const xs = Array.from(
      { length: cols + 1 },
      (_, i) => padX + (i / cols) * innerWidth
    ).map((x) => Math.round(x) + 0.5);

    const vSegments = [
      { startY: 0, endY: segH },
      { startY: y1End, endY: y2End },
      { startY: y2End + 24, endY: height },
    ];
    const hYs = [segH + 12, y2End + 12];

    const verticalPath = vSegments
      .map(({ startY, endY }) => xs.map((x) => `M${x} ${startY}V${endY}`).join(""))
      .join("");

    const horizontalPath = hYs
      .map((y) => {
        if (xs.length < 2) return "";
        const firstX = xs[0];
        const lastX = xs[xs.length - 1];
        const mids = xs
          .slice(0, -1)
          .map((x, idx) => `M${x + 12} ${y}H${xs[idx + 1] - 12}`);
        return [`M0 ${y}H${firstX - 12}`, ...mids, `M${lastX + 12} ${y}H${width}`].join(
          ""
        );
      })
      .join("");

    const crossPath = xs
      .flatMap((x) =>
        hYs.flatMap((y) => [`M${x} ${y - 6}V${y + 6}`, `M${x - 6} ${y}H${x + 6}`])
      )
      .join("");

    return { verticalPath, horizontalPath, crossPath };
  }, [height, padX, width]);

  if (blocked) return null;

  return (
    <div className="z-20 fixed inset-0 w-full h-full pointer-events-none mix-blend-difference">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block shape-rendering-crispEdges"
      >
        <path d={verticalPath} stroke={LINE_STROKE} strokeWidth="1" fill="none" />
        <path
          d={horizontalPath}
          stroke={LINE_STROKE}
          strokeWidth="1"
          fill="none"
        />
        <path
          d={crossPath}
          stroke="#FFFFFF"
          strokeWidth="1"
          fill="none"
          opacity={0.4}
        />
      </svg>
    </div>
  );
}
