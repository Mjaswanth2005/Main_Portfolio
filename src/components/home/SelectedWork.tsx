"use client";

import { createRef, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  GITHUB_HIGHLIGHTS,
  WORK_ITEMS,
  type WorkCategory,
} from "@/lib/work-items";
import { usePasscodeAccessLookup } from "@/components/providers/PasscodeAccessProvider";
import { TransitionLink } from "@/components/shell/TransitionLink";

export const SELECTED_WORK_SECTION_ID = "selected-work";

const FILTER_OPTIONS: Array<{ id: "all" | WorkCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "ai", label: "Agentic AI" },
  { id: "cloud", label: "Cloud & DevOps" },
  { id: "ml", label: "ML & Research" },
  { id: "credentials", label: "Credentials" },
];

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
  const [activeFilter, setActiveFilter] = useState<"all" | WorkCategory>("all");
  const [rowGap, setRowGap] = useState(0);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const isAllowed = usePasscodeAccessLookup();

  const allItems = useMemo(
    () => WORK_ITEMS.filter((w) => !w.passcodeProtected || isAllowed(w.href)),
    [isAllowed]
  );

  const visibleCount = useMemo(
    () =>
      activeFilter === "all"
        ? allItems.length
        : allItems.filter((w) => w.category === activeFilter).length,
    [allItems, activeFilter]
  );

  const refsMap = useMemo(() => {
    return allItems.reduce<Record<string, RefObject<HTMLDivElement | null>>>(
      (acc, item) => {
        acc[item.href] = createRef<HTMLDivElement | null>();
        return acc;
      },
      {}
    );
  }, [allItems]);

  const targets = useMemo<DomWorkPlaneTarget[]>(
    () =>
      allItems.map((item) => ({
        href: item.href,
        imageUrl: item.imageUrl,
        hoverImageUrl: item.hoverImageUrl,
        targetRef: refsMap[item.href],
      })),
    [allItems, refsMap]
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

    const imgs = allItems.map((item) => {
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
  }, [allItems]);

  return (
    <section
      id={SELECTED_WORK_SECTION_ID}
      className="scroll-mt-24 px-4 lg:px-14 py-18 lg:py-24 w-full"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 lg:mb-14 pb-4 border-b border-line px-2">
        <div className="space-y-1">
          <p className="font-mono-2 text-xs text-l2 uppercase tracking-wider">
            Selected Work &amp; Case Studies ({visibleCount})
          </p>
          <h2
            className="font-bold text-2xl lg:text-4xl text-l1 uppercase tracking-tight"
            style={{ fontVariationSettings: '"wdth" 115' }}
          >
            Featured Systems
          </h2>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Filter projects by domain"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = activeFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(opt.id)}
                className={`px-2.5 py-1 font-mono-2 text-xs uppercase transition-colors cursor-pointer border ${
                  active
                    ? "bg-selection text-black border-transparent"
                    : "border-line text-l2 hover:text-l1 hover:border-l2"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={gridRef}
        className="grid grid-cols-12 w-full"
        style={{ rowGap: `${rowGap}px` }}
      >
        {allItems.map((item) => {
          const isHidden =
            activeFilter !== "all" && item.category !== activeFilter;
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
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between items-center gap-3 min-w-0 text-xs lg:text-sm uppercase">
                  <span className="flex-1 min-w-0 truncate font-medium text-l1">
                    {item.name}
                  </span>
                  <div className="flex items-center gap-2 sm:gap-3 font-mono-2 tabular-nums whitespace-nowrap shrink-0 text-l2">
                    <span>{item.year}</span>
                    <span
                      className="hidden lg:inline-flex items-center gap-1 text-l1 opacity-60 group-hover:opacity-100 transition-opacity"
                      aria-hidden="true"
                    >
                      <span>{item.type !== "post" ? item.type : "case"}</span>
                      <span>↗</span>
                    </span>
                  </div>
                </div>
                <p className="text-xs lg:text-sm text-l2 line-clamp-2 leading-relaxed">
                  {item.summary}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 border border-line font-mono-2 text-[10px] text-l2 uppercase"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </>
          );

          return (
            <article
              key={item.href}
              className={`${item.gridClass}${isHidden ? " hidden" : ""}`}
              aria-hidden={isHidden}
            >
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

      <div className="mt-20 lg:mt-28 px-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 mb-6 border-b border-line">
          <div>
            <p className="font-mono-2 text-xs text-l2 uppercase tracking-wider">
              Open Source &amp; Deployed Builds
            </p>
            <h3
              className="font-bold text-xl lg:text-2xl text-l1 uppercase tracking-tight"
              style={{ fontVariationSettings: '"wdth" 115' }}
            >
              More on GitHub
            </h3>
          </div>
          <a
            href="https://github.com/Mjaswanth2005?tab=repositories"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono-2 text-xs text-l2 hover:text-l1 uppercase underline underline-offset-4 decoration-(--label-3) hover:decoration-(--label-1) transition-colors"
          >
            All 31 Repositories ↗
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GITHUB_HIGHLIGHTS.map((repo) => (
            <div
              key={repo.name}
              className="flex flex-col justify-between gap-4 p-4 lg:p-5 border border-line bg-be/40 hover:border-l2 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm lg:text-base font-medium text-l1">
                    {repo.name}
                  </span>
                  <div className="flex items-center gap-2 font-mono-2 text-[11px] text-l2 uppercase">
                    {repo.stars ? (
                      <span className="px-1.5 py-0.5 bg-selection text-black">
                        ★ {repo.stars}
                      </span>
                    ) : null}
                    <span>{repo.language}</span>
                  </div>
                </div>
                <p className="text-xs lg:text-sm text-l2 leading-relaxed">
                  {repo.description}
                </p>
              </div>
              <div className="flex items-center gap-4 pt-1 font-mono-2 text-xs uppercase">
                <a
                  href={repo.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-l1 underline underline-offset-4 decoration-(--label-3) hover:decoration-(--label-1)"
                >
                  Source ↗
                </a>
                {repo.liveUrl ? (
                  <a
                    href={repo.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-l2 hover:text-l1 underline underline-offset-4 decoration-(--label-3) hover:decoration-(--label-1)"
                  >
                    Live Demo ↗
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
