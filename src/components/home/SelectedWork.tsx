"use client";

import { createRef, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { WORK_ITEMS } from "@/lib/work-items";
import { usePasscodeAccessLookup } from "@/components/providers/PasscodeAccessProvider";
import { TransitionLink } from "@/components/shell/TransitionLink";

export const SELECTED_WORK_SECTION_ID = "selected-work";

export interface DomWorkPlaneTarget {
  href: string;
  imageUrl: string;
  hoverImageUrl?: string;
  targetRef: RefObject<HTMLDivElement | null>;
}

const aspectCache: Record<string, string> = {};

export default function SelectedWork({
  onImagesChange,
}: {
  onImagesChange?: (targets: DomWorkPlaneTarget[]) => void;
}) {
  const [aspects, setAspects] = useState<Record<string, string>>(() => ({
    ...aspectCache,
  }));
  const [rowGap, setRowGap] = useState(0);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const isAllowed = usePasscodeAccessLookup();

  const visibleItems = useMemo(
    () => WORK_ITEMS.filter((w) => !w.passcodeProtected || isAllowed(w.href)),
    [isAllowed]
  );

  const refsMap = useMemo(() => {
    return visibleItems.reduce<Record<string, RefObject<HTMLDivElement | null>>>(
      (acc, item) => {
        acc[item.href] = createRef<HTMLDivElement | null>();
        return acc;
      },
      {}
    );
  }, [visibleItems]);

  const targets = useMemo<DomWorkPlaneTarget[]>(
    () =>
      visibleItems.map((item) => ({
        href: item.href,
        imageUrl: item.imageUrl,
        hoverImageUrl: item.hoverImageUrl,
        targetRef: refsMap[item.href],
      })),
    [visibleItems, refsMap]
  );

  useEffect(() => {
    onImagesChange?.(targets);
    return () => {
      onImagesChange?.([]);
    };
  }, [onImagesChange, targets]);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const sync = () => setRowGap(el.clientWidth / 12);
    sync();
    const ro = new ResizeObserver(() => sync());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const setAspect = (url: string, w: number, h: number) => {
      if (cancelled || w <= 0 || h <= 0) return;
      const ratio = `${w} / ${h}`;
      if (aspectCache[url] !== ratio) aspectCache[url] = ratio;
      setAspects((prev) =>
        prev[url] === ratio ? prev : { ...prev, [url]: ratio }
      );
    };

    const imgs = visibleItems.map((item) => {
      const img = new window.Image();
      img.decoding = "async";
      img.onload = () => setAspect(item.imageUrl, img.naturalWidth, img.naturalHeight);
      img.src = item.imageUrl;
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setAspect(item.imageUrl, img.naturalWidth, img.naturalHeight);
      }
      return img;
    });

    return () => {
      cancelled = true;
      for (const img of imgs) img.onload = null;
    };
  }, [visibleItems]);

  return (
    <section
      id={SELECTED_WORK_SECTION_ID}
      className="px-4 lg:px-14 py-18 lg:py-24 w-full"
    >
      <div
        ref={gridRef}
        className="grid grid-cols-12 w-full"
        style={{ rowGap: `${rowGap}px` }}
      >
        {visibleItems.map((item) => {
          const external =
            item.href.startsWith("http://") || item.href.startsWith("https://");
          const cardClass = "group block space-y-3 p-2";
          const ariaLabel = external
            ? `${item.name} - ${item.year} (external)`
            : `${item.name} - ${item.year}`;

          const inner = (
            <>
              <div
                ref={refsMap[item.href]}
                aria-hidden="true"
                className="relative w-full pointer-events-none select-none"
                style={{ aspectRatio: aspects[item.imageUrl] ?? "1 / 1" }}
              >
                {item.codingProject && (
                  <span
                    className="top-0 right-0 z-10 absolute bg-selection px-1 font-mono-2 text-black text-xs uppercase pointer-events-none select-none"
                    aria-hidden="true"
                  >
                    Coding Project
                  </span>
                )}
              </div>
              <div className="flex justify-between items-center gap-3 min-w-0 text-xs lg:text-sm uppercase">
                <span className="flex-1 min-w-0 truncate">{item.name}</span>
                <div className="flex items-center gap-2 sm:gap-3 font-mono-2 tabular-nums whitespace-nowrap shrink-0">
                  <span>{item.year}</span>
                  {item.type !== "post" && (
                    <span
                      className="hidden lg:inline-flex items-center gap-1"
                      aria-hidden="true"
                    >
                      <span>{item.type}</span>
                      <span>↗</span>
                    </span>
                  )}
                </div>
              </div>
            </>
          );

          return (
            <article key={item.href} className={item.gridClass}>
              {external ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cardClass}
                  aria-label={ariaLabel}
                >
                  {inner}
                </a>
              ) : (
                <TransitionLink
                  href={item.href}
                  className={cardClass}
                  aria-label={ariaLabel}
                >
                  {inner}
                </TransitionLink>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
