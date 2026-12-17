"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { scrollController, subscribeLenisMetrics } from "@/lib/scroll-store";
import { getViewportSnapshot, subscribeViewport } from "@/lib/viewport-store";

const CIRCUMFERENCE = 2 * Math.PI * 12;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function subscribeAllScroll(cb: () => void): () => void {
  const unsubLenis = subscribeLenisMetrics(cb);
  let unsubNative: (() => void) | null = null;

  const bindEl = (el: HTMLElement | null) => {
    unsubNative?.();
    const target: EventTarget = el ?? window;
    target.addEventListener("scroll", cb, { passive: true });
    unsubNative = () => target.removeEventListener("scroll", cb);
  };

  bindEl(scrollController.getContainerEl());
  const unsubContainer = scrollController.subscribeContainerEl((el) => {
    bindEl(el);
    cb();
  });

  return () => {
    unsubLenis();
    unsubContainer();
    unsubNative?.();
    unsubNative = null;
  };
}

const CFG = {
  SVG_HEIGHT: 200,
  TRACK_START: 6,
  TRACK_END: 194,
  TRACK_LENGTH: 188,
  HIDE_DELAY: 2000,
  INITIAL_SHOW_DURATION: 3000,
};

export function Scrollbar({ hidden = false }: { hidden?: boolean }) {
  const containerEl = scrollController.useContainerEl();
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const thumbRef = useRef<SVGPathElement | null>(null);
  const circleRef = useRef<SVGCircleElement | null>(null);
  const [visible, setVisible] = useState(true);
  const [transitionReady, setTransitionReady] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragAbortRef = useRef<AbortController | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ startY: 0, startScrollTop: 0 });

  useLayoutEffect(() => {
    return () => {
      dragAbortRef.current?.abort();
      dragAbortRef.current = null;
    };
  }, []);

  const bumpVisibility = useCallback((delay = CFG.HIDE_DELAY) => {
    setVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
    }, delay);
  }, []);

  useEffect(() => {
    if (!containerEl) return;
    hideTimerRef.current = setTimeout(
      () => setVisible(false),
      CFG.INITIAL_SHOW_DURATION
    );
    const raf = requestAnimationFrame(() => setTransitionReady(true));
    return () => {
      cancelAnimationFrame(raf);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [containerEl]);

  useEffect(() => {
    if (!containerEl) return;

    const syncThumb = () => {
      const top = scrollController.getScrollTopPx();
      const past = top >= 36;
      setScrolledPastHero((prev) => (prev === past ? prev : past));

      const totalH = Math.max(1, containerEl.scrollHeight);
      const clientH = Math.max(1, containerEl.clientHeight);
      const progress = clamp(top / Math.max(1, totalH - clientH), 0, 1);
      const trackLen = CFG.TRACK_LENGTH;
      const thumbLen = Math.max(20, trackLen * clamp(clientH / totalH, 0, 1));
      const thumbStart = CFG.TRACK_START + progress * (trackLen - thumbLen);

      thumbRef.current?.setAttribute(
        "d",
        `M 16 ${thumbStart} V ${thumbStart + thumbLen}`
      );
      circleRef.current?.setAttribute(
        "stroke-dashoffset",
        String(CIRCUMFERENCE * (1 - progress))
      );
    };

    syncThumb();

    const unsubScroll = subscribeAllScroll(() => {
      syncThumb();
      if (!isDraggingRef.current) bumpVisibility(CFG.HIDE_DELAY);
    });
    const unsubVp = subscribeViewport(() => syncThumb());

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => syncThumb())
        : null;
    ro?.observe(containerEl);
    if (containerEl.firstElementChild instanceof HTMLElement) {
      ro?.observe(containerEl.firstElementChild);
    }

    const rafs: number[] = [];
    let tries = 3;
    const tick = () => {
      syncThumb();
      tries -= 1;
      if (tries > 0) rafs.push(requestAnimationFrame(tick));
    };
    rafs.push(requestAnimationFrame(tick));

    const onLoad = () => syncThumb();
    window.addEventListener("load", onLoad, { passive: true });

    return () => {
      unsubScroll();
      unsubVp();
      ro?.disconnect();
      window.removeEventListener("load", onLoad);
      for (const id of rafs) cancelAnimationFrame(id);
    };
  }, [containerEl, bumpVisibility]);

  const handleScrollTop = useCallback(() => {
    scrollController.scrollToTop("smooth");
  }, []);

  const getScrollDims = useCallback(() => {
    const el = scrollController.getContainerEl();
    const totalH = el
      ? el.scrollHeight
      : Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
          1
        );
    const clientH = el
      ? el.clientHeight
      : Math.max(1, getViewportSnapshot().height || window.innerHeight || 1);
    return { el, totalH, clientH, validH: Math.max(1, totalH - clientH) };
  }, []);

  const onDragMove = useCallback(
    (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dy = e.clientY - dragStartRef.current.startY;
      const { totalH, clientH, validH } = getScrollDims();
      const thumbLen = Math.max(
        20,
        CFG.TRACK_LENGTH * (totalH > 0 ? clamp(clientH / totalH, 0, 1) : 1)
      );
      const movable = CFG.TRACK_LENGTH - thumbLen;
      if (movable <= 0) return;
      const nextTop = dragStartRef.current.startScrollTop + (validH / movable) * dy;
      scrollController.lenisScrollTo(nextTop, { immediate: true });
    },
    [getScrollDims]
  );

  const onDragEnd = useCallback(() => {
    isDraggingRef.current = false;
    dragAbortRef.current?.abort();
    dragAbortRef.current = null;
    document.body.style.userSelect = "";
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), CFG.HIDE_DELAY);
  }, []);

  if (!containerEl) return null;

  return (
    <>
      <div
        className={`pointer-events-auto top-1/2 right-0 bottom-0 z-30 fixed w-14 px-3 h-50 -translate-y-1/2 hidden lg:block ${transitionReady ? "transition-opacity duration-500" : ""} ${visible ? "opacity-100" : "opacity-0"}${hidden ? " hidden!" : ""}`}
        aria-hidden={hidden}
        onMouseEnter={() => {
          setVisible(true);
          if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        }}
        onMouseLeave={() => {
          if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          hideTimerRef.current = setTimeout(() => setVisible(false), CFG.HIDE_DELAY);
        }}
      >
        <svg
          width="32"
          height="200"
          viewBox="0 0 32 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = e.clientY - rect.top;
            const scaleY = CFG.SVG_HEIGHT / rect.height;
            const t =
              (clamp(relY * scaleY, CFG.TRACK_START, CFG.TRACK_END) -
                CFG.TRACK_START) /
              (CFG.TRACK_END - CFG.TRACK_START);
            const { validH } = getScrollDims();
            scrollController.lenisScrollTo(t * validH, { immediate: false });
          }}
        >
          <path
            d="M 16 6 V 194"
            stroke="currentColor"
            strokeOpacity={0.2}
            strokeWidth="6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            ref={thumbRef}
            d="M 16 6 V 6"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinejoin="round"
            strokeLinecap="round"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              isDraggingRef.current = true;
              dragStartRef.current = {
                startY: e.clientY,
                startScrollTop: scrollController.getScrollTopPx(),
              };
              if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
              setVisible(true);
              document.body.style.userSelect = "none";
              dragAbortRef.current?.abort();
              dragAbortRef.current = new AbortController();
              const { signal } = dragAbortRef.current;
              document.addEventListener("mousemove", onDragMove, { signal });
              document.addEventListener("mouseup", onDragEnd, { signal });
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </svg>
      </div>

      <div
        className={`pointer-events-auto lg:hidden right-0 bottom-0 z-30 fixed flex justify-center items-center px-6 py-6${hidden ? " hidden" : ""}`}
        role="button"
        tabIndex={hidden ? -1 : 0}
        aria-label="Scroll to top"
        aria-hidden={hidden}
        onClick={handleScrollTop}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleScrollTop();
          }
        }}
      >
        <svg
          width="24px"
          height="24px"
          viewBox="0 0 32 32"
          className={`${scrolledPastHero ? "scale-100" : "scale-50"} transition-all duration-[0.66s] ease-66 pointer-events-none`}
        >
          <circle
            r="12"
            cy="16"
            cx="16"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeWidth={scrolledPastHero ? "4" : "8"}
            stroke="currentColor"
            strokeOpacity={scrolledPastHero ? 0.2 : 1}
            transform="rotate(-90 16 16)"
            style={{
              transition:
                "stroke-opacity 0.66s cubic-bezier(0.66, 0, 0.01, 1), stroke-width 0.66s cubic-bezier(0.66, 0, 0.01, 1)",
            }}
          />
          <circle
            ref={circleRef}
            r="12"
            cy="16"
            cx="16"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeWidth={scrolledPastHero ? "4" : "8"}
            stroke="currentColor"
            strokeDashoffset={CIRCUMFERENCE}
            strokeDasharray={CIRCUMFERENCE}
            transform="rotate(-90 16 16)"
            style={{
              transition:
                "stroke-opacity 0.66s cubic-bezier(0.66, 0, 0.01, 1), stroke-width 0.66s cubic-bezier(0.66, 0, 0.01, 1)",
            }}
          />
        </svg>
      </div>
    </>
  );
}
