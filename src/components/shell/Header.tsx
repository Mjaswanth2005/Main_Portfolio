"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  useFullscreenTransitionController,
  useRouteTransitionController,
} from "@/components/providers/FullscreenTransitionProvider";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import { useShellMedia } from "@/components/providers/ShellMediaProvider";
import { usePointerPosition } from "@/components/providers/PointerProvider";
import {
  HYPERSPACE_TRANSITION_CLASS,
  isHyperspaceActiveNow,
  useHyperspaceThreshold,
  useIsMobile,
} from "@/lib/hyperspace-store";
import { useViewport } from "@/lib/viewport-store";
import { scrollController, subscribeLenisMetrics, getLenisMetricsSnapshot } from "@/lib/scroll-store";
import { useBrowserName } from "@/lib/browser";
import { useShanghaiWeather } from "@/lib/use-weather";
import { ScrambleText } from "@/components/shell/ScrambleText";
import {
  DOTTED_DEFAULT,
  DOTTED_WHITE,
  TransitionLink,
} from "@/components/shell/TransitionLink";
import { ThemeToggle, SoundToggle } from "@/components/shell/Toggles";
import { GlobeSvg, useHeroBlocking } from "@/components/shell/GlobeSvg";
import { GridOverlay } from "@/components/shell/GridOverlay";
import { Scrollbar } from "@/components/shell/Scrollbar";
import { CONTACT_SECTION_ID } from "@/components/shell/Footer";

export const PENDING_SCROLL_ANCHOR_SESSION_KEY = "hq:pendingScrollAnchor";
const HINT_KEYS = new Set(["l", "d", "a", "s", "t", "b"]);
const SELECTED_WORK_ID = "selected-work";

function useNearBottom(threshold = 0.5): boolean {
  const [nearBottom, setNearBottom] = useState(false);

  useEffect(() => {
    const check = () => {
      const { scrollTop, limit, viewportHeight } = getLenisMetricsSnapshot();
      const next = Math.max(0, limit - scrollTop) <= viewportHeight * Math.min(1, Math.max(0, threshold));
      setNearBottom(next);
    };
    check();
    return subscribeLenisMetrics(check);
  }, [threshold]);

  return nearBottom;
}

export default function Header() {
  const pathname = usePathname();
  const { menuOpen, setMenuOpen } = useFullscreenTransitionController();
  const { startNavigation } = useRouteTransitionController();
  const isHeroBlocked = useHeroBlocking();
  const openedInHyperspaceRef = useRef(false);
  const [hintCount, setHintCount] = useState(0);

  const showHint = useCallback(() => setHintCount((c) => c + 1), []);
  const hideHint = useCallback(() => setHintCount((c) => Math.max(0, c - 1)), []);
  const resetHint = useCallback(() => setHintCount(0), []);

  const { theme } = useThemeMode();
  const { soundEnabled } = useShellMedia();
  const prevPrefsRef = useRef({ theme, soundEnabled });

  useEffect(() => {
    const prev = prevPrefsRef.current;
    if (prev.theme !== theme || prev.soundEnabled !== soundEnabled) {
      prevPrefsRef.current = { theme, soundEnabled };
      setHintCount((c) => (c > 0 ? 0 : c));
    }
  }, [theme, soundEnabled]);

  useEffect(() => {
    if (!menuOpen) openedInHyperspaceRef.current = false;
  }, [menuOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      ) {
        return;
      }
      const k = e.key.length === 1 ? e.key.toLowerCase() : "";
      if (HINT_KEYS.has(k)) resetHint();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resetHint]);

  const { uvRef } = usePointerPosition();
  const { width, height } = useViewport();
  const [coords, setCoords] = useState({ x: 640, y: 360 });
  const isMobile = useIsMobile();
  const browserName = useBrowserName();
  const isHyperspace = useHyperspaceThreshold();

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      const nextX = Math.round((uvRef.current?.x ?? 0.5) * width);
      const nextY = Math.round((1 - (uvRef.current?.y ?? 0.5)) * height);
      setCoords((prev) =>
        prev.x === nextX && prev.y === nextY ? prev : { x: nextX, y: nextY }
      );
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, [uvRef, width, height]);

  const linkClass = isHyperspace ? DOTTED_WHITE : DOTTED_DEFAULT;
  const barColor = menuOpen ? "bg-l1" : isHyperspace ? "bg-white" : "bg-l1";
  const barBase = `h-0.5 ${barColor} absolute transition-all duration-[1200ms] ease-66`;
  const menuWhite = menuOpen && openedInHyperspaceRef.current;
  const mobileMenuLinkClass = menuWhite ? DOTTED_WHITE : DOTTED_DEFAULT;
  const mobileToggleClass = `${DOTTED_DEFAULT} p-2 text-l1 uppercase cursor-pointer pointer-events-auto ${HYPERSPACE_TRANSITION_CLASS}`;
  const isNearBottom = useNearBottom(0.5);

  scrollController.useScrollEdgeShortcuts();

  const navigateAnchor = (selector: string) => {
    setMenuOpen(false);
    if (pathname === "/") {
      scrollController.lenisScrollTo(selector);
      return;
    }
    sessionStorage.setItem(PENDING_SCROLL_ANCHOR_SESSION_KEY, selector);
    startNavigation("/");
  };

  useEffect(() => {
    if (isHeroBlocked) setMenuOpen(false);
  }, [isHeroBlocked, setMenuOpen]);

  useEffect(() => {
    if (!isMobile) setMenuOpen(false);
  }, [isMobile, setMenuOpen]);

  const coordX = coords.x.toString().padStart(4, "0");
  const coordY = coords.y.toString().padStart(4, "0");

  const [clock, setClock] = useState("--:--");
  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      const hh = d.getHours().toString().padStart(2, "0");
      const mm = d.getMinutes().toString().padStart(2, "0");
      setClock(`${hh}:${mm}`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const currentYear = new Date().getFullYear();
  const { temp } = useShanghaiWeather();

  return (
    <>
      <header
        className={`z-50 fixed inset-0 flex flex-col justify-between font-mono-2 pointer-events-none ${HYPERSPACE_TRANSITION_CLASS} ${isHyperspace ? "text-white" : "text-l1"}`}
      >
        <div
          className={`flex justify-between items-center px-4 lg:px-14 py-4 lg:py-7 text-base transition-colors duration-300 ${
            isHyperspace || menuOpen ? "" : "bg-b1/75 backdrop-blur-md"
          }`}
        >
          <TransitionLink
            dotted
            dottedTone={menuOpen ? "default" : isHyperspace ? "white" : "default"}
            className={`p-2 font-sans font-bold uppercase pointer-events-auto ${HYPERSPACE_TRANSITION_CLASS} ${menuOpen ? "text-l1" : ""}`}
            style={{ fontVariationSettings: '"wght" 700, "wdth" 120' }}
            href="/"
          >
            <ScrambleText text="jaswanth" startDelayMs={300} scrambleColors={false} />
            <ScrambleText
              text=".design"
              startDelayMs={300}
              scrambleColors={false}
            />
          </TransitionLink>

          <div className="hidden lg:flex flex-wrap justify-between items-center gap-x-3 gap-y-2 pointer-events-auto basis-1/2 xl:basis-1/3">
            <button
              type="button"
              className={`${linkClass} p-2 uppercase cursor-pointer`}
              onClick={() => navigateAnchor(`#${SELECTED_WORK_ID}`)}
            >
              <ScrambleText text="Work" startDelayMs={300} scrambleColors={false} />
            </button>
            <button
              type="button"
              className={`${linkClass} p-2 uppercase cursor-pointer`}
              onClick={() => navigateAnchor(`#${CONTACT_SECTION_ID}`)}
            >
              <ScrambleText
                text="Contact"
                startDelayMs={300}
                scrambleColors={false}
              />
            </button>
            <ThemeToggle
              className={`${linkClass} p-2 uppercase cursor-pointer pointer-events-auto`}
              light="THEME[L]"
              dark="THEME[D]"
              system="THEME[A]"
              startDelayMs={300}
              scrambleColors={false}
              onPointerEnter={showHint}
              onPointerLeave={hideHint}
              onPointerDown={resetHint}
            />
            <SoundToggle
              className={`${linkClass} p-2 uppercase cursor-pointer pointer-events-auto`}
              startDelayMs={300}
              scrambleColors={false}
              onPointerEnter={showHint}
              onPointerLeave={hideHint}
              onPointerDown={resetHint}
            />
          </div>

          {!isHeroBlocked && (
            <div
              className="lg:hidden flex flex-row justify-end items-center gap-4 col-span-6 p-2 cursor-pointer pointer-events-auto"
              onClick={() =>
                setMenuOpen((prev) => {
                  const next = !prev;
                  if (next) openedInHyperspaceRef.current = isHyperspaceActiveNow();
                  return next;
                })
              }
            >
              <div className="relative w-6 h-6">
                <div
                  className={`${menuOpen ? "w-0 delay-150 opacity-0" : "w-6"} top-1.5 ${barBase}`}
                />
                <div
                  className={`${menuOpen ? "w-0 opacity-0" : "w-6 delay-150"} bottom-1.5 ${barBase}`}
                />
                <div
                  className={`${menuOpen ? "w-6 delay-150" : "w-0 opacity-0"} right-0 rotate-45 ${barBase} top-2.75`}
                />
                <div
                  className={`${menuOpen ? "w-6" : "w-0 opacity-0 delay-150"} right-0 -rotate-45 ${barBase} bottom-2.75`}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-between px-4 lg:px-14 py-4 lg:py-7">
          {pathname === "/" && isNearBottom ? (
            <ScrambleText
              key="copy"
              className="p-2 uppercase"
              text={`Jaswanth (c) ${currentYear}`}
              startDelayMs={300}
              letterDelayMs={40}
              scrambleColors={false}
            />
          ) : (
            <>
              <ScrambleText
                key="time-mobile"
                className={`lg:hidden p-2 uppercase ${HYPERSPACE_TRANSITION_CLASS} ${menuOpen ? "text-l1" : ""}`}
                text={`${clock}${temp ? ` ${temp}°C` : ""}`}
                startDelayMs={300}
                letterDelayMs={40}
                scrambleColors={false}
              />
              <ScrambleText
                key="time-desktop"
                className="hidden lg:inline p-2 uppercase"
                text={`GMT+5:30 IN ${clock}${temp ? ` ${temp}°C` : ""}`}
                startDelayMs={300}
                letterDelayMs={40}
                scrambleColors={false}
              />
            </>
          )}

          <ScrambleText
            className={`${linkClass} hidden lg:inline lg:bottom-7 lg:left-1/2 lg:fixed p-2 lg:-translate-x-1/2 cursor-pointer pointer-events-auto`}
            onClick={() => scrollController.scrollToTop("smooth")}
            onPointerEnter={showHint}
            onPointerLeave={hideHint}
            onPointerDown={resetHint}
            text={`${coordX} X ${coordY} Y`}
            startDelayMs={300}
            letterDelayMs={40}
            scrambleColors={false}
          />

          {!isHeroBlocked && (
            <GlobeSvg className="hidden lg:block p-2 shrink-0" />
          )}

          {menuOpen && (
            <>
              <ThemeToggle
                className={mobileToggleClass}
                light="THEME[L]"
                dark="THEME[D]"
                system="THEME[A]"
                startDelayMs={300}
                scrambleColors={false}
              />
              <SoundToggle
                className={mobileToggleClass}
                startDelayMs={300}
                scrambleColors={false}
              />
            </>
          )}
        </div>

        {!isHeroBlocked && <Scrollbar hidden={menuOpen} />}
      </header>

      {pathname === "/" && <GridOverlay />}

      <AnimatePresence>
        {hintCount > 0 && (
          <motion.div
            key="nav-hint-panel"
            className="hidden top-24 right-0 left-0 z-50 fixed lg:flex flex-row-reverse px-4 lg:px-14 w-full pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.25, 1, 0.5, 1] }}
          >
            <div className="*:z-1 *:relative flex flex-col bg-be p-2 font-mono-2 text-l1 xl:basis-1/3 basis-1/2">
              <ScrambleText
                text="Press [L] for light mode, [D] for dark mode, [A] for auto mode, or click THEME. Press [S] to pause or resume background music, or click SOUND; your choice is saved in this browser. [T] scroll to top, [B] scroll to bottom."
                startDelayMs={0}
                letterDelayMs={10}
              />
              <br />
              <span className="flex flex-row justify-between">
                <ScrambleText
                  text={browserName}
                  startDelayMs={200}
                  letterDelayMs={10}
                />
                <ScrambleText
                  text={`${width} × ${height}`}
                  startDelayMs={200}
                  letterDelayMs={10}
                />
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {menuOpen && (
        <div className="lg:hidden z-40 fixed inset-0 flex flex-col justify-center items-start px-6 lg:px-16 py-6 lg:py-8 font-mono-2 text-[10svw] text-l1">
          <TransitionLink
            dotted
            dottedTone={menuWhite ? "white" : "default"}
            useActiveClass
            href="/"
            activeClass=""
            className="uppercase"
            onClick={() => setMenuOpen(false)}
          >
            <ScrambleText text="Home" startDelayMs={300} />
          </TransitionLink>
          <button
            type="button"
            className={`${mobileMenuLinkClass} uppercase text-left cursor-pointer`}
            onClick={() => navigateAnchor(`#${SELECTED_WORK_ID}`)}
          >
            <ScrambleText text="Work" startDelayMs={400} />
          </button>
          <button
            type="button"
            className={`${mobileMenuLinkClass} uppercase text-left cursor-pointer`}
            onClick={() => navigateAnchor(`#${CONTACT_SECTION_ID}`)}
          >
            <ScrambleText text="Contact" startDelayMs={500} />
          </button>
        </div>
      )}
    </>
  );
}
