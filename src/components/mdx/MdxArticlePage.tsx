"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import extractColors from "@wenhaoqi/wasm_design_utils/extract-colors";
import { oklch2rgb_abs, rgb2oklch } from "@wenhaoqi/wasm_design_utils/color";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";
import { scrollController, scrollToMdxAnchorTarget } from "@/lib/scroll-store";
import { ArticleFooter } from "@/components/mdx/ArticleFooter";
import type { ArticleData } from "@/data/articles";

const L_TARGET = { dark: 0.17, light: 0.8 } as const;
const ALPHA_TARGET = { dark: 0.95, light: 0.92 } as const;
const CHROMA_CAP = { dark: 0.018, light: 0.012 } as const;
const backdropCache = new Map<string, string>();
const backdropPending = new Map<string, Promise<string | null>>();

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function defaultBackdrop(theme: "dark" | "light"): string {
  return `rgba(0,0,0,${ALPHA_TARGET[theme]})`;
}

async function computeBackdropColor(
  img: HTMLImageElement,
  theme: "dark" | "light"
): Promise<string | null> {
  const src = img.currentSrc || img.src;
  if (!src) return null;
  const key = `${theme}:${src}`;
  const cached = backdropCache.get(key);
  if (cached) return cached;
  const inflight = backdropPending.get(key);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      const swatches = await extractColors(img, {
        pixels: 12000,
        distance: 0.22,
        saturationDistance: 0.2,
        lightnessDistance: 0.2,
        hueDistance: 1 / 12,
        crossOrigin: "anonymous",
      });
      if (!swatches || swatches.length === 0) return null;
      const top = swatches[0];
      try {
        const lch = await rgb2oklch(top.red, top.green, top.blue);
        const cap = CHROMA_CAP[theme];
        const c = lch.C <= cap ? lch.C : cap;
        const { R, G, B } = await oklch2rgb_abs(L_TARGET[theme], c, lch.h);
        const rgba = `rgba(${clampByte(R)},${clampByte(G)},${clampByte(B)},${ALPHA_TARGET[theme]})`;
        backdropCache.set(key, rgba);
        return rgba;
      } catch {
        const rgba = `rgba(${clampByte(top.red)},${clampByte(top.green)},${clampByte(top.blue)},${ALPHA_TARGET[theme]})`;
        backdropCache.set(key, rgba);
        return rgba;
      }
    } catch {
      return null;
    } finally {
      backdropPending.delete(key);
    }
  })();

  backdropPending.set(key, task);
  return task;
}

const ARTICLE_PROSE_CLASS =
  "space-y-4 [&_p]:text-sm [&_p]:text-l1 [&_p]:leading-relaxed lg:[&_p]:text-base [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-0 [&_ul]:space-y-0 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-0 [&_ol]:space-y-0 [&_li]:text-l1 [&_li]:leading-relaxed [&_li::marker]:text-[var(--selection-bg)] [&_blockquote]:border-l-4 [&_blockquote]:border-[var(--selection-bg)] [&_blockquote]:pl-4 [&_blockquote]:text-l2 [&_blockquote_p]:text-l2 [&_blockquote_li]:text-l2 [&_blockquote_strong]:text-l2 [&_blockquote_em]:text-l2 [&_blockquote_a]:!text-l2 [&_blockquote_a]:underline [&_blockquote_a]:underline-offset-4 [&_blockquote_a]:decoration-[color:var(--label-3)] [&_blockquote_a]:transition-colors [&_blockquote_a]:lg:hover:!text-l1 [&_blockquote_a]:lg:hover:decoration-[color:var(--label-2)] [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-[rgba(var(--label-d),0.08)] [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.9em] [&_:not(pre)>code]:text-l1 [&_hr]:my-8 [&_hr]:h-px [&_hr]:w-full [&_hr]:border-0 [&_hr]:bg-line [&_u]:no-underline [&_u]:pb-[6px] [&_u]:[box-decoration-break:clone] [&_u]:[-webkit-box-decoration-break:clone] [&_u]:[background-image:radial-gradient(circle_at_center,var(--color-l2)_0.65px,transparent_0.7px)] [&_u]:[background-size:5px_3px] [&_u]:[background-repeat:repeat-x] [&_u]:[background-position:left_bottom]";

export default function MdxArticlePage({ article }: { article: ArticleData }) {
  const { resolvedTheme } = useThemeMode();
  const { startNavigation } = useRouteTransitionController();
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [activeId, setActiveId] = useState<string>(article.toc[0]?.id ?? "");

  const [zoomedImg, setZoomedImg] = useState<{
    src: string;
    alt: string;
    imgEl: HTMLImageElement;
  } | null>(null);
  const [backdropBg, setBackdropBg] = useState(() =>
    defaultBackdrop("dark")
  );
  const mounted = typeof document !== "undefined";

  useEffect(() => {
    if (!zoomedImg) return;
    let cancelled = false;
    const cached = backdropCache.get(
      `${resolvedTheme}:${zoomedImg.imgEl.currentSrc || zoomedImg.imgEl.src}`
    );
    if (cached) setBackdropBg(cached);
    void computeBackdropColor(zoomedImg.imgEl, resolvedTheme).then((col) => {
      if (!cancelled) setBackdropBg(col ?? defaultBackdrop(resolvedTheme));
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomedImg(null);
    };
    window.addEventListener("keydown", onKeyDown);
    const container = scrollController.getContainerEl();
    const prevOverflow = container?.style.overflow ?? "";
    if (container) container.style.overflow = "hidden";
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKeyDown);
      if (container) container.style.overflow = prevOverflow;
    };
  }, [zoomedImg, resolvedTheme]);

  // Track active TOC section based on scroll position
  useEffect(() => {
    if (article.toc.length === 0) return;
    const container = scrollController.getContainerEl();
    const syncActive = () => {
      let current = article.toc[0]?.id ?? "";
      for (const item of article.toc) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 140) current = item.id;
      }
      setActiveId(current);
    };
    syncActive();
    const target: EventTarget = container ?? window;
    target.addEventListener("scroll", syncActive, { passive: true });
    return () => target.removeEventListener("scroll", syncActive);
  }, [article.toc]);

  // Delegate interactive clicks inside article body (zoom images, copy code, anchor links, internal nav)
  const handleBodyClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // 1. Code block COPY button
      const copyBtn = target.closest(
        'button[aria-label="Copy code"]'
      ) as HTMLButtonElement | null;
      if (copyBtn) {
        e.preventDefault();
        const codeBlockWrapper = copyBtn.closest("div")?.parentElement;
        const codeEl = codeBlockWrapper?.querySelector("pre code");
        if (codeEl) {
          const lines = Array.from(codeEl.children).map((lineEl) => {
            const spans = Array.from(lineEl.children);
            return spans.length > 1 ? spans[1]?.textContent ?? "" : lineEl.textContent ?? "";
          });
          const text = lines.length > 0 ? lines.join("\n") : codeEl.textContent ?? "";
          void navigator.clipboard?.writeText(text).then(() => {
            copyBtn.textContent = "COPIED";
            window.setTimeout(() => {
              if (copyBtn.isConnected) copyBtn.textContent = "COPY";
            }, 1500);
          });
        }
        return;
      }

      // 2. Zoomable image
      const img = target.closest(
        "[data-mdx-figure] img"
      ) as HTMLImageElement | null;
      if (img) {
        setZoomedImg({
          src: img.currentSrc || img.src,
          alt: img.alt || "",
          imgEl: img,
        });
        return;
      }

      // 3. Links (hash anchors + internal transition links)
      const anchor = target.closest("a") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (href.startsWith("#") && href !== "#") {
        const id = decodeURIComponent(href.slice(1));
        const el = document.getElementById(id);
        if (el) {
          e.preventDefault();
          scrollToMdxAnchorTarget(el);
          history.replaceState(null, "", href);
          if (anchor.closest("h1, h2, h3, h4, h5, h6")) {
            void navigator.clipboard?.writeText(window.location.href).catch(() => {});
          }
        }
        return;
      }
      if (
        href.startsWith("/") &&
        !href.startsWith("//") &&
        !anchor.hasAttribute("download") &&
        e.button === 0 &&
        !(e.metaKey || e.altKey || e.ctrlKey || e.shiftKey)
      ) {
        e.preventDefault();
        startNavigation(href);
      }
    },
    [startNavigation]
  );

  // Hover precompute WASM backdrop color on fine pointer devices
  const handleBodyMouseOver = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
      const target = e.target as HTMLElement | null;
      const img = target?.closest(
        "[data-mdx-figure] img"
      ) as HTMLImageElement | null;
      if (img && img.complete) {
        void computeBackdropColor(img, resolvedTheme);
      }
    },
    [resolvedTheme]
  );

  return (
    <>
      {article.toc.length > 0 && (
        <nav
          aria-label="本页目录"
          className="pointer-events-auto fixed inset-y-0 left-0 z-20 hidden min-h-0 w-[320px] flex-col overflow-hidden 2xl:flex pl-14 pr-2"
        >
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain no-scrollbar">
              <div className="box-border flex min-h-full flex-col py-7">
                <div className="flex min-h-0 flex-1 flex-col justify-center gap-1 p-2 text-sm leading-snug text-l2">
                  {article.toc.map((item) => {
                    const isCurrent = item.id === activeId;
                    return (
                      <a
                        key={item.href}
                        href={item.href}
                        title={item.title}
                        aria-current={isCurrent ? "location" : undefined}
                        style={{ paddingLeft: `${item.paddingLeft}px` }}
                        onClick={(e) => {
                          e.preventDefault();
                          const targetEl = document.getElementById(item.id);
                          if (targetEl) {
                            scrollToMdxAnchorTarget(targetEl);
                            history.replaceState(null, "", item.href);
                            setActiveId(item.id);
                          }
                        }}
                        className={`block min-w-0 shrink-0 cursor-pointer truncate rounded-md py-0.5 transition-colors hover:text-l1 ${isCurrent ? "text-l1" : "text-l2"}`}
                      >
                        {item.title}
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </nav>
      )}

      <article
        data-mdx-article="true"
        className="mx-auto px-6 py-18 lg:py-24 w-full max-w-[880px] text-l1"
      >
        <div className={ARTICLE_PROSE_CLASS}>
          <div
            ref={bodyRef}
            className="space-y-4"
            onClick={handleBodyClick}
            onMouseOver={handleBodyMouseOver}
            dangerouslySetInnerHTML={{ __html: article.bodyHtml }}
          />
          <ArticleFooter updated={article.updated} />
        </div>
      </article>

      {mounted &&
        createPortal(
          <AnimatePresence
            onExitComplete={() => setBackdropBg(defaultBackdrop(resolvedTheme))}
          >
            {zoomedImg && (
              <motion.div
                key="zoomable-image-overlay"
                className="z-1000 fixed inset-0 isolate flex justify-center items-center overflow-hidden cursor-zoom-out"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                onClick={() => setZoomedImg(null)}
                role="dialog"
                aria-modal="true"
                aria-label={zoomedImg.alt}
              >
                <motion.div
                  aria-hidden="true"
                  className="z-0 absolute inset-0 backface-hidden"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  style={{
                    backgroundColor: backdropBg,
                    transition: "background-color 500ms ease-out",
                  }}
                />
                <motion.img
                  src={zoomedImg.src}
                  alt={zoomedImg.alt}
                  crossOrigin="anonymous"
                  initial={{ scale: 0.96, opacity: 0.8 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.96, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="z-10 relative max-w-[92vw] max-h-[92vh] object-contain pointer-events-none select-none backface-hidden"
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
