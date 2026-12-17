"use client";

import { useEffect, useState } from "react";
import type { HTMLAttributes } from "react";
import { useThemeMode } from "@/components/providers/ThemeModeProvider";
import type { ThemePreference } from "@/components/providers/ThemeModeProvider";
import { useShellMedia } from "@/components/providers/ShellMediaProvider";
import { ScrambleText } from "@/components/shell/ScrambleText";

const THEME_CYCLE: ThemePreference[] = ["light", "dark", "system"];

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  );
}

export interface ThemeToggleProps extends HTMLAttributes<HTMLSpanElement> {
  light?: string;
  dark?: string;
  system?: string;
  startDelayMs?: number;
  scrambleColors?: boolean;
}

export function ThemeToggle({
  light = "1",
  dark = "2",
  system = "3",
  onClick,
  onKeyDown,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  startDelayMs = 600,
  scrambleColors = true,
  ...rest
}: ThemeToggleProps) {
  const { theme, setTheme } = useThemeMode();
  const [interacted, setInteracted] = useState(false);

  useEffect(() => {
    const onWindowKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isEditable(e.target)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "l") {
        setInteracted(true);
        setTheme("light");
      } else if (key === "d") {
        setInteracted(true);
        setTheme("dark");
      } else if (key === "a") {
        setInteracted(true);
        setTheme("system");
      }
    };
    window.addEventListener("keydown", onWindowKey);
    return () => window.removeEventListener("keydown", onWindowKey);
  }, [setTheme]);

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(theme);
    setTheme(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]);
  };

  const label = theme === "light" ? light : theme === "dark" ? dark : system;

  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={`Theme: ${theme}`}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) {
          setInteracted(true);
          cycleTheme();
        }
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!e.defaultPrevented && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          setInteracted(true);
          cycleTheme();
        }
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      {...rest}
    >
      <ScrambleText
        key={theme}
        text={label}
        startDelayMs={interacted ? 100 : startDelayMs}
        scrambleColors={scrambleColors}
      />
    </span>
  );
}

const SPINNER_FRAMES = ["|", "/", "-", "\\"];

function SoundSpinnerLabel({
  enabled,
  delay,
  scrambleColors,
}: {
  enabled: boolean;
  delay: number;
  scrambleColors: boolean;
}) {
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % SPINNER_FRAMES.length);
    }, 130);
    return () => window.clearInterval(id);
  }, [enabled]);

  const glyph = enabled ? SPINNER_FRAMES[frameIdx] : "·";

  return (
    <ScrambleText
      text={`SOUND[${glyph}]`}
      startDelayMs={delay}
      letterDelayMs={80}
      scrambleColors={scrambleColors}
    />
  );
}

export interface SoundToggleProps extends HTMLAttributes<HTMLSpanElement> {
  startDelayMs?: number;
  scrambleColors?: boolean;
}

export function SoundToggle({
  onClick,
  onKeyDown,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  className,
  startDelayMs = 600,
  scrambleColors = true,
  ...rest
}: SoundToggleProps) {
  const { soundEnabled, setSoundEnabled } = useShellMedia();
  const [interacted, setInteracted] = useState(false);

  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={
        soundEnabled ? "Sound playing, click to pause" : "Sound paused, click to play"
      }
      aria-pressed={soundEnabled}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) {
          setInteracted(true);
          setSoundEnabled(!soundEnabled);
        }
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!e.defaultPrevented && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          setInteracted(true);
          setSoundEnabled(!soundEnabled);
        }
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      className={`inline-flex shrink-0 items-baseline gap-0 ${className ?? ""} normal-case`}
      {...rest}
    >
      <SoundSpinnerLabel
        key={soundEnabled ? "on" : "off"}
        enabled={soundEnabled}
        delay={interacted ? 100 : startDelayMs}
        scrambleColors={scrambleColors}
      />
    </span>
  );
}
