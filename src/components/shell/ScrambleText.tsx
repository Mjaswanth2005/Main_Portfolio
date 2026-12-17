"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CSSProperties,
  FocusEventHandler,
  MouseEventHandler,
  PointerEventHandler,
} from "react";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";

export function useInViewport({
  once = true,
  threshold = 0.1,
  root = null,
  rootMargin,
}: {
  once?: boolean;
  threshold?: number | number[];
  root?: Element | null;
  rootMargin?: string;
} = {}) {
  const [el, setEl] = useState<Element | null>(null);
  const [hasEnteredViewport, setHasEnteredViewport] = useState(false);

  const ref = useCallback((node: Element | null) => {
    setEl(node);
  }, []);

  useEffect(() => {
    if (!el || (once && hasEnteredViewport)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting) {
          setHasEnteredViewport(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setHasEnteredViewport(false);
        }
      },
      { threshold, root, rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [el, once, hasEnteredViewport, threshold, root, rootMargin]);

  return { ref, hasEnteredViewport };
}

const SCRAMBLE_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*+-=?/<>[]{}";

const DEFAULT_COLORS = {
  light: ["#c0fe04", "#607F02"],
  dark: ["#c0fe04", "#DFFF81"],
};

const activeTickers = new Set<(now: number) => void>();
let sharedInterval: number | null = null;

function subscribeTicker(cb: (now: number) => void): () => void {
  activeTickers.add(cb);
  if (sharedInterval === null) {
    sharedInterval = window.setInterval(() => {
      const now = performance.now();
      for (const listener of activeTickers) {
        listener(now);
      }
    }, 40);
  }
  return () => {
    activeTickers.delete(cb);
    if (activeTickers.size === 0 && sharedInterval !== null) {
      window.clearInterval(sharedInterval);
      sharedInterval = null;
    }
  };
}

function randomGlyph(): string {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
}

export type ScramblePart =
  | string
  | {
      length: number;
      scramble?: string;
      settled: React.ReactNode;
      className?: string;
    };

interface NormalizedPartText {
  kind: "text";
  value: string;
}

interface NormalizedPartSlot {
  kind: "slot";
  length: number;
  scramble: string;
  settled: React.ReactNode;
  className?: string;
}

type NormalizedPart = NormalizedPartText | NormalizedPartSlot;

function renderSettledParts(parts: NormalizedPart[]) {
  return parts.map((part, idx) => {
    if (part.kind === "text") {
      const lines = part.value.split("\n");
      return (
        <span key={`text-${idx}`}>
          {lines.flatMap((line, lineIdx) =>
            lineIdx < lines.length - 1
              ? [line, <br key={`text-${idx}-br-${lineIdx}`} />]
              : [line]
          )}
        </span>
      );
    }
    return <span key={`slot-${idx}`}>{part.settled}</span>;
  });
}

export interface ScrambleTextProps {
  text?: string;
  parts?: ScramblePart[];
  className?: string;
  style?: CSSProperties;
  onClick?: MouseEventHandler<HTMLSpanElement>;
  onMouseEnter?: MouseEventHandler<HTMLSpanElement>;
  onMouseLeave?: MouseEventHandler<HTMLSpanElement>;
  onPointerEnter?: PointerEventHandler<HTMLSpanElement>;
  onPointerLeave?: PointerEventHandler<HTMLSpanElement>;
  onPointerDown?: PointerEventHandler<HTMLSpanElement>;
  onFocus?: FocusEventHandler<HTMLSpanElement>;
  onBlur?: FocusEventHandler<HTMLSpanElement>;
  colors?: string[] | { light?: string[]; dark?: string[] };
  startDelayMs?: number;
  letterDelayMs?: number;
  reverse?: boolean;
  scrambleColors?: boolean;
}

export function ScrambleText({
  text,
  parts,
  className,
  style,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onFocus,
  onBlur,
  colors = DEFAULT_COLORS,
  startDelayMs = 0,
  letterDelayMs = 80,
  reverse = false,
  scrambleColors = true,
}: ScrambleTextProps) {
  const [now, setNow] = useState(0);
  const [done, setDone] = useState(false);
  const { resolvedTheme } = useThemeMode();
  const { allowScrambleLines } = useRouteTransitionController();
  const { ref, hasEnteredViewport } = useInViewport({ threshold: 0.1 });
  const startedAtRef = useRef(0);
  const hasStartedRef = useRef(false);

  const normalized = useMemo<NormalizedPart[]>(() => {
    return (parts ?? [text ?? ""]).map((p) => {
      if (typeof p === "string") {
        return { kind: "text", value: p };
      }
      const scrambleStr =
        p.scramble ?? (p.length > 0 ? " ".repeat(p.length) : "");
      return {
        kind: "slot",
        length: p.length,
        scramble: scrambleStr.slice(0, p.length).padEnd(p.length, " "),
        settled: p.settled,
        className: p.className,
      };
    });
  }, [parts, text]);

  const totalChars = useMemo(
    () =>
      normalized.reduce(
        (acc, p) => acc + (p.kind === "text" ? p.value.length : p.length),
        0
      ),
    [normalized]
  );

  const stepDuration = 2 * letterDelayMs;
  const charScrambleDuration = 2 * stepDuration;
  const totalDuration = useMemo(
    () =>
      startDelayMs +
      (totalChars > 0 ? (totalChars - 1) * letterDelayMs : 0) +
      charScrambleDuration,
    [totalChars, startDelayMs, letterDelayMs, charScrambleDuration]
  );

  useEffect(() => {
    if (done || !hasEnteredViewport || !allowScrambleLines || hasStartedRef.current) {
      return;
    }
    hasStartedRef.current = true;
    startedAtRef.current = performance.now();
    setNow(startedAtRef.current);

    let unsub: (() => void) | null = subscribeTicker((t) => {
      setNow(t);
      if (t - startedAtRef.current >= totalDuration) {
        setDone(true);
        unsub?.();
        unsub = null;
      }
    });

    return () => {
      unsub?.();
      unsub = null;
    };
  }, [hasEnteredViewport, allowScrambleLines, totalDuration, done]);

  const elapsed = Math.max(0, now - (startedAtRef.current + startDelayMs));
  const isRevealing =
    allowScrambleLines &&
    hasEnteredViewport &&
    now >= startedAtRef.current + startDelayMs;

  const palette = useMemo(() => {
    if (Array.isArray(colors)) return colors;
    if (resolvedTheme === "dark") {
      return colors.dark ?? colors.light ?? [];
    }
    return colors.light ?? colors.dark ?? [];
  }, [colors, resolvedTheme]);

  const handlers = {
    onClick,
    onMouseEnter,
    onMouseLeave,
    onPointerEnter,
    onPointerLeave,
    onPointerDown,
    onFocus,
    onBlur,
  };

  if (done) {
    return (
      <span ref={ref} className={className} style={style} {...handlers}>
        {renderSettledParts(normalized)}
      </span>
    );
  }

  if (!isRevealing) {
    return (
      <span
        ref={ref}
        className={className}
        style={{ ...style, opacity: 0 }}
        {...handlers}
      >
        {renderSettledParts(normalized)}
      </span>
    );
  }

  let charCursor = 0;

  return (
    <span ref={ref} className={className} style={style} {...handlers}>
      {normalized.map((part, pIdx) => {
        if (part.kind === "text") {
          const chars = part.value.split("");
          return (
            <span key={`text-${pIdx}`}>
              {chars.map((ch, cIdx) => {
                if (ch === "\n") {
                  charCursor += 1;
                  return <br key={`newline-${pIdx}-${cIdx}`} />;
                }
                const order = reverse
                  ? totalChars - 1 - charCursor
                  : charCursor;
                charCursor += 1;
                if (ch === " ") {
                  return <span key={`space-${pIdx}-${cIdx}`}> </span>;
                }
                const startMs = order * letterDelayMs;
                const endMs = startMs + charScrambleDuration;
                if (elapsed < startMs) {
                  return (
                    <span
                      key={`char-${pIdx}-${cIdx}`}
                      style={{ opacity: 0 }}
                    >
                      {ch}
                    </span>
                  );
                }
                if (elapsed < endMs) {
                  const colorIdx = Math.min(
                    1,
                    Math.floor((elapsed - startMs) / stepDuration)
                  );
                  const color = scrambleColors ? palette[colorIdx] : undefined;
                  return (
                    <span
                      key={`char-${pIdx}-${cIdx}`}
                      style={color ? { color } : undefined}
                    >
                      {randomGlyph()}
                    </span>
                  );
                }
                return <span key={`char-${pIdx}-${cIdx}`}>{ch}</span>;
              })}
            </span>
          );
        }

        const chars = part.scramble.split("");
        return (
          <span key={`slot-${pIdx}`} className={part.className}>
            {chars.map((ch, cIdx) => {
              const order = reverse ? totalChars - 1 - charCursor : charCursor;
              charCursor += 1;
              const startMs = order * letterDelayMs;
              const endMs = startMs + charScrambleDuration;
              if (elapsed < startMs) {
                return (
                  <span
                    key={`slot-char-${pIdx}-${cIdx}`}
                    style={{ opacity: 0 }}
                  >
                    {ch}
                  </span>
                );
              }
              if (elapsed < endMs) {
                const colorIdx = Math.min(
                  1,
                  Math.floor((elapsed - startMs) / stepDuration)
                );
                const color = scrambleColors ? palette[colorIdx] : undefined;
                return (
                  <span
                    key={`slot-char-${pIdx}-${cIdx}`}
                    style={color ? { color } : undefined}
                  >
                    {randomGlyph()}
                  </span>
                );
              }
              return <span key={`slot-char-${pIdx}-${cIdx}`}>{ch}</span>;
            })}
          </span>
        );
      })}
    </span>
  );
}
