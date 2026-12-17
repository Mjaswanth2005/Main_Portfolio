"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Lenis as ReactLenis, useLenis } from "lenis/react";
import { frame } from "motion/react";
import { bindLenisInstance, scrollController } from "@/lib/scroll-store";
import { useShellMedia } from "@/components/providers/ShellMediaProvider";

function LenisBinder() {
  const lenis = useLenis();

  useEffect(() => {
    bindLenisInstance(lenis ?? null);
    scrollController.setLenisInstance(lenis ?? null);
    return () => {
      bindLenisInstance(null);
      scrollController.setLenisInstance(null);
    };
  }, [lenis]);

  useEffect(() => {
    if (!lenis) return;
    frame.update((data) => {
      lenis.raf(data.timestamp);
    }, true);
  }, [lenis]);

  return null;
}

function HomeScrollWrapper({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<{ wrapper?: HTMLElement | null } | null>(null);

  useEffect(() => {
    scrollController.setContainerEl(lenisRef.current?.wrapper ?? null);
    return () => scrollController.setContainerEl(null);
  }, []);

  return (
    <ReactLenis
      ref={lenisRef as never}
      options={{
        lerp: 0.1,
        smoothWheel: true,
        syncTouch: true,
        anchors: true,
        autoRaf: false,
      }}
      className="w-full h-full overflow-y-auto overscroll-contain no-scrollbar"
    >
      <LenisBinder />
      {children}
    </ReactLenis>
  );
}

function SubpageScrollWrapper({ children }: { children: React.ReactNode }) {
  const divRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollController.setContainerEl(divRef.current);
    return () => scrollController.setContainerEl(null);
  }, []);

  return (
    <div
      ref={divRef}
      className="w-full h-full overflow-y-auto overscroll-contain no-scrollbar"
    >
      {children}
    </div>
  );
}

export function LenisShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const containerEl = scrollController.useContainerEl();

  useEffect(() => {
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    const resetToTop = () => {
      if (!window.location.hash) {
        if (containerEl) {
          containerEl.scrollTo({ top: 0, left: 0, behavior: "auto" });
          requestAnimationFrame(() =>
            containerEl.scrollTo({ top: 0, left: 0, behavior: "auto" })
          );
          return;
        }
        window.scrollTo(0, 0);
        requestAnimationFrame(() => window.scrollTo(0, 0));
      }
    };
    resetToTop();
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) resetToTop();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [containerEl]);

  useEffect(() => {
    if (!containerEl || !window.location.hash) return;
    let id = window.location.hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // ignore decode errors
    }
    const scrollToTarget = () => {
      const target = document.getElementById(id);
      if (!target) return;
      const top =
        target.getBoundingClientRect().top -
        containerEl.getBoundingClientRect().top +
        containerEl.scrollTop -
        96;
      scrollController.lenisScrollTo(Math.max(0, top), { immediate: true });
    };
    requestAnimationFrame(() => requestAnimationFrame(scrollToTarget));
  }, [pathname, containerEl]);

  return (
    <div className="fixed inset-0 w-full h-full">
      {isHome ? (
        <HomeScrollWrapper>{children}</HomeScrollWrapper>
      ) : (
        <SubpageScrollWrapper>{children}</SubpageScrollWrapper>
      )}
    </div>
  );
}

export function FontsGate({ children }: { children: React.ReactNode }) {
  const { fontsReady } = useShellMedia();
  return (
    <div
      className={fontsReady ? "" : "invisible pointer-events-none select-none"}
      aria-hidden={!fontsReady}
    >
      {children}
    </div>
  );
}
