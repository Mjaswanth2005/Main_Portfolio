"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import dynamic from "next/dynamic";
import { useLenis } from "lenis/react";
import { ScrambleText } from "@/components/shell/ScrambleText";
import { TransitionLink } from "@/components/shell/TransitionLink";
import { PENDING_SCROLL_ANCHOR_SESSION_KEY } from "@/components/shell/Header";
import { Footer } from "@/components/shell/Footer";
import SelectedWork from "@/components/home/SelectedWork";
import type { DomWorkPlaneTarget } from "@/components/home/SelectedWork";
import { HyperSpaceSection } from "@/components/home/HyperSpaceSection";
import { SvgSignature } from "@/components/home/SvgSignature";
import type { DomImageLayer } from "@/components/home/HomeCanvas";

const Leva = dynamic(() => import("leva").then((m) => m.Leva), { ssr: false });
const HomeCanvas = dynamic(() => import("@/components/home/HomeCanvas"), {
  ssr: false,
});
import { getLenisMetricsSnapshot, scrollController, subscribeLenisMetrics } from "@/lib/scroll-store";
import { subscribeViewport } from "@/lib/viewport-store";
import {
  getOverlayProgress,
  normalizeOverlay01,
  setOverlayProgress,
  type SectionRectInfo,
} from "@/components/home/scene-helpers";

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function sameSectionRect(a?: SectionRectInfo, b?: SectionRectInfo): boolean {
  if (!a || !b) return false;
  return (
    a.name === b.name &&
    Math.abs(a.x - b.x) <= 0.5 &&
    Math.abs(a.y - b.y) <= 0.5 &&
    Math.abs(a.width - b.width) <= 0.5 &&
    Math.abs(a.height - b.height) <= 0.5
  );
}

function useSectionPositions(
  inputs: Array<{ name: string; ref: RefObject<HTMLElement | null> }>
): SectionRectInfo[] {
  const [sections, setSections] = useState<SectionRectInfo[]>([]);
  const inputsRef = useRef(inputs);

  useLayoutEffect(() => {
    inputsRef.current = inputs;
  }, [inputs]);

  const scheduleMeasureRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let raf = 0;
    let queued = false;

    const measure = () => {
      queued = false;
      const container = scrollController.getContainerEl();
      const scrollTop = scrollController.getScrollTopPx();
      const next: SectionRectInfo[] = [];

      for (const item of inputsRef.current) {
        const el = item.ref.current;
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        let vx = rect.left;
        let vy = rect.top;
        let x = rect.left + window.scrollX;
        let y = rect.top + scrollTop;
        if (container) {
          const cr = container.getBoundingClientRect();
          vx = rect.left - cr.left;
          vy = rect.top - cr.top;
          x = vx + container.scrollLeft;
          y = vy + scrollTop;
        }
        next.push({
          name: item.name,
          viewportX: vx,
          viewportY: vy,
          x,
          y,
          width: rect.width,
          height: rect.height,
          ref: item.ref,
        });
      }

      setSections((prev) => {
        if (prev.length !== next.length) return next;
        for (let i = 0; i < prev.length; i++) {
          if (!sameSectionRect(prev[i], next[i])) return next;
        }
        return prev;
      });
    };

    const schedule = () => {
      if (!queued) {
        queued = true;
        raf = window.requestAnimationFrame(measure);
      }
    };

    scheduleMeasureRef.current = schedule;
    schedule();

    window.addEventListener("resize", schedule);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    const unsubContainer = scrollController.subscribeContainerEl(() => schedule());

    return () => {
      scheduleMeasureRef.current = null;
      window.removeEventListener("resize", schedule);
      vv?.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      unsubContainer();
      window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts?.ready) return;
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) scheduleMeasureRef.current?.();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    scheduleMeasureRef.current?.();
  }, [inputs]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    let ro: ResizeObserver | null = null;
    const bindContainer = (el: HTMLElement | null) => {
      ro?.disconnect();
      ro = null;
      if (el && scheduleMeasureRef.current) {
        ro = new ResizeObserver(() => scheduleMeasureRef.current?.());
        ro.observe(el);
      }
    };
    bindContainer(scrollController.getContainerEl());
    const unsub = scrollController.subscribeContainerEl((el) => {
      bindContainer(el);
      scheduleMeasureRef.current?.();
    });
    return () => {
      unsub();
      ro?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const obs: ResizeObserver[] = [];
    for (const item of inputsRef.current) {
      const el = item.ref.current;
      if (!el) continue;
      const ro = new ResizeObserver(() => scheduleMeasureRef.current?.());
      ro.observe(el);
      obs.push(ro);
    }
    return () => {
      for (const ro of obs) ro.disconnect();
    };
  }, [inputs]);

  return sections;
}

export default function HomePage() {
  const [workTargets, setWorkTargets] = useState<DomWorkPlaneTarget[]>([]);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const activate = () => {
      if (!cancelled) setCanvasReady(true);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(activate, { timeout: 650 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(activate, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const aboutRef = useRef<HTMLDivElement | null>(null);
  const hyperRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLElement | null>(null);

  const trackedInputs = useMemo(
    () => [
      { name: "banner", ref: bannerRef },
      ...workTargets.map((w) => ({ name: w.href, ref: w.targetRef })),
      { name: "hyper-space", ref: hyperRef },
      { name: "footer", ref: footerRef as RefObject<HTMLElement | null> },
    ],
    [workTargets]
  );

  const sectionPosition = useSectionPositions(trackedInputs);
  const hyperSection = useMemo(
    () => sectionPosition.find((s) => s.name === "hyper-space"),
    [sectionPosition]
  );

  const sectionsRef = useRef<SectionRectInfo[]>([]);
  useEffect(() => {
    sectionsRef.current = sectionPosition;
  }, [sectionPosition]);

  const domImages = useMemo<{ layers: DomImageLayer[] }>(
    () => ({
      layers: [
        {
          key: "about",
          imageUrl: "/img/m3.png",
          targetRef: aboutRef,
        },
        ...workTargets.map((w) => ({
          key: w.href,
          imageUrl: w.imageUrl,
          hoverImageUrl: w.hoverImageUrl,
          targetRef: w.targetRef,
        })),
      ],
    }),
    [workTargets]
  );

  const lenis = useLenis();
  useEffect(() => {
    if (!lenis) return;
    const pending = sessionStorage.getItem(PENDING_SCROLL_ANCHOR_SESSION_KEY);
    if (pending) {
      sessionStorage.removeItem(PENDING_SCROLL_ANCHOR_SESSION_KEY);
      lenis.resize();
      requestAnimationFrame(() => {
        lenis.resize();
        lenis.scrollTo(pending, { lerp: 0.1, force: true });
      });
    }
  }, [lenis]);

  useEffect(() => {
    const syncOverlay = () => {
      const find = (name: string) =>
        sectionsRef.current.find((s) => s.name === name) ?? null;
      const banner = find("banner");
      const footer = find("footer");
      const vh = Math.max(1, scrollController.getViewportHeightPx());
      const scrollTop = getLenisMetricsSnapshot().scrollTop;
      const minGap = Math.max(1, 0.25 * vh);
      const bannerBottom = banner ? banner.y - scrollTop + banner.height : vh;
      const topRatio = clamp01(
        (vh - bannerBottom) / Math.max(1, vh - minGap)
      );
      const footerTop = footer ? footer.y - scrollTop : 0;
      const botRatio = clamp01(footerTop / vh);
      const val = normalizeOverlay01(topRatio * botRatio);
      if (Math.abs(getOverlayProgress() - val) > 0.001) {
        setOverlayProgress(val);
      }
    };

    syncOverlay();
    const unsubScroll = subscribeLenisMetrics(syncOverlay);
    const unsubVp = subscribeViewport(syncOverlay);
    return () => {
      unsubScroll();
      unsubVp();
    };
  }, [sectionPosition]);

  return (
    <>
      <div
        ref={bannerRef}
        className="grid grid-cols-12 grid-rows-[auto_1fr] px-4 lg:px-14 py-18 lg:py-24 w-full h-dvh lg:h-screen"
      >
        <div
          key="home-hero-meta"
          className="flex flex-col order-2 lg:order-1 lg:grid lg:grid-cols-12 col-span-12 font-mono text-base"
        >
          <span className="hidden lg:block lg:col-span-3 xl:col-span-2 lg:col-start-1 xl:col-start-1 p-2 font-sans font-medium text-[4svw] sm:text-2xl lg:text-3xl leading-tight">
            <ScrambleText text="Cloud &" startDelayMs={300} letterDelayMs={10} />
            <br />
            <ScrambleText
              text="Agentic AI"
              startDelayMs={300}
              letterDelayMs={10}
            />
          </span>
          <ScrambleText
            className="hidden lg:block lg:col-span-3 xl:col-span-2 lg:col-start-4 xl:col-start-5 p-2 text-balance"
            text="Automating cloud. Building agentic AI."
            startDelayMs={300}
            letterDelayMs={10}
          />
          <ScrambleText
            className="col-span-12 lg:col-span-6 xl:col-span-4 lg:col-start-7 xl:col-start-9 mt-auto lg:mt-0 p-2"
            text="I'm M Jaswanth, a B.Tech CSE (Cloud Computing) student at SRMIST Chennai (CGPA 8.2). Building AWS infrastructure, DevSecOps pipelines, data pipelines & LLM workflows."
            startDelayMs={0}
            letterDelayMs={6}
          />
        </div>

        <h1
          className="flex flex-col self-end order-1 lg:order-2 col-span-12 px-2 font-bold text-[7.2svw] lg:text-[6svw] 2xl:text-[5svw] xl:text-[5.6svw] uppercase leading-none"
          style={{ fontVariationSettings: '"wdth" 120' }}
        >
          <ScrambleText text="I engineer" startDelayMs={300} />
          <ScrambleText text="cloud systems" startDelayMs={500} />
          <ScrambleText text="& agentic AI" startDelayMs={700} />
        </h1>
      </div>

      <div className="grid grid-cols-12 px-4 lg:px-14 py-18 lg:py-24 lg:pb-28 w-full">
        <div className="relative col-span-12 sm:col-span-4 lg:col-span-3 p-2">
          <SvgSignature className="-top-1/32 -left-1/12 absolute w-3/4 pointer-events-none" />
          <div ref={aboutRef} className="aspect-square" />
        </div>
        <div className="flex flex-col justify-start items-start gap-6 col-span-12 sm:col-span-7 lg:col-span-8 sm:col-start-6 lg:col-start-5 text-base lg:text-xl leading-none">
          <p
            className="p-2 w-full text-l1 md:text-[4.2svw] text-xl leading-[1.3] md:leading-none select-text"
            style={{ fontFamily: '"tiktok", sans-serif' }}
          >
            <span>
              Hands-on in Python, SQL, AWS, Terraform, Docker/Kubernetes, and
              Claude API agentic pipelines, shipping resilient cloud and AI
              products.
            </span>
          </p>
          <p
            className="p-2 w-full text-l2 md:text-[4.2svw] text-xl leading-[1.3] md:leading-none select-text"
            style={{ fontFamily: '"tiktok", sans-serif' }}
          >
            <span>
              3× AWS Certified (
              <TransitionLink
                href="/credentials"
                className="inline text-l1 underline underline-offset-[0.08em] decoration-solid decoration-(--label-3) transition-[text-decoration-color] duration-150 ease-out lg:[@media(hover:hover)]:hover:decoration-(--label-1)"
              >
                Cloud, Developer &amp; AI Practitioner
              </TransitionLink>
              ), IEEE IC3ET 2026 published author on{" "}
              <TransitionLink
                href="/queue-optimizer"
                className="inline text-l1 underline underline-offset-[0.08em] decoration-solid decoration-(--label-3) transition-[text-decoration-color] duration-150 ease-out lg:[@media(hover:hover)]:hover:decoration-(--label-1)"
              >
                Real-Time Queue Optimizer
              </TransitionLink>
              , and 2nd Place at{" "}
              <TransitionLink
                href="/achievements"
                className="inline text-l1 underline underline-offset-[0.08em] decoration-solid decoration-(--label-3) transition-[text-decoration-color] duration-150 ease-out lg:[@media(hover:hover)]:hover:decoration-(--label-1)"
              >
                Robotics Challenge 2026
              </TransitionLink>
              .
            </span>
          </p>

          <div className="w-full px-2 pt-2 space-y-6">
            <div className="flex flex-wrap items-center gap-2 font-mono-2 text-xs uppercase">
              <span className="px-2.5 py-1 border border-l2/40 bg-be/70 text-l1">
                3× AWS Certified
              </span>
              <span className="px-2.5 py-1 border border-line text-l2">
                IEEE IC3ET 2026
              </span>
              <span className="px-2.5 py-1 border border-line text-l2">
                31+ GitHub Repos
              </span>
              <span className="px-2.5 py-1 border border-line text-l2">
                55★ Telco_customer
              </span>
              <span className="px-2.5 py-1 border border-line text-l2">
                SRMIST CSE &apos;27 · 8.2 CGPA
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full font-mono text-xs lg:text-sm">
              <div className="p-4 border border-line bg-be/40 space-y-2">
                <div className="font-mono-2 text-[11px] text-l2 uppercase">
                  01 / Cloud &amp; DevSecOps
                </div>
                <p className="text-l1 leading-relaxed">
                  AWS (EC2, S3, IAM, RDS, VPC, Lambda), Terraform, Docker, k3s,
                  Argo CD, GitHub Actions, Prometheus &amp; Grafana.
                </p>
              </div>
              <div className="p-4 border border-line bg-be/40 space-y-2">
                <div className="font-mono-2 text-[11px] text-l2 uppercase">
                  02 / Agentic AI &amp; MCP
                </div>
                <p className="text-l1 leading-relaxed">
                  Claude API, LangGraph, CrewAI, RAG, Streamable HTTP MCP
                  Servers (/mcp), code-enforced guardrails &amp; AI evals.
                </p>
              </div>
              <div className="p-4 border border-line bg-be/40 space-y-2">
                <div className="font-mono-2 text-[11px] text-l2 uppercase">
                  03 / Data &amp; ML Systems
                </div>
                <p className="text-l1 leading-relaxed">
                  Python, SQL, FastAPI, PostgreSQL/Supabase, PyTorch, OpenCV,
                  YOLO &amp; predictive analytics pipelines.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono-2 text-xs uppercase">
              <a
                href="https://github.com/Mjaswanth2005"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 border border-line hover:border-l1 text-l1 transition-colors"
              >
                GitHub ↗
              </a>
              <a
                href="https://www.linkedin.com/in/m-jaswanth"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 border border-line hover:border-l1 text-l1 transition-colors"
              >
                LinkedIn ↗
              </a>
              <TransitionLink
                href="/credentials"
                className="px-3 py-1.5 border border-line hover:border-l1 text-l2 hover:text-l1 transition-colors"
              >
                Credentials &amp; Stack →
              </TransitionLink>
            </div>
          </div>
        </div>
      </div>

      <SelectedWork onImagesChange={setWorkTargets} />
      <HyperSpaceSection sectionRef={hyperRef} hyperSection={hyperSection} />
      <Footer ref={footerRef} />
      {canvasReady ? (
        <>
          <Leva hidden collapsed={false} />
          <div className="top-0 left-0 -z-1 fixed w-full h-dvh lg:h-screen">
            <HomeCanvas sectionPosition={sectionPosition} domImages={domImages} />
          </div>
        </>
      ) : null}
    </>
  );
}
