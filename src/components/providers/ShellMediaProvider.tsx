"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

interface ShellMediaContextValue {
  fontsReady: boolean;
  soundEnabled: boolean;
  setSoundEnabled: (next: boolean) => void;
}

const SOUND_KEY = "sound";
const BGM_SRC = "/bgm.mp3";
const ShellMediaContext = createContext<ShellMediaContextValue | null>(null);

const FONT_DEFS = [
  {
    family: "tiktok",
    url: "/fonts/TikTokSans.ttf",
    descriptors: {
      weight: "100 900",
      style: "normal",
      display: "swap",
    } as FontFaceDescriptors,
    testFont: "16px tiktok",
  },
  {
    family: "mono",
    url: "/fonts/GeistMono[wght].ttf",
    descriptors: {
      weight: "100 900",
      style: "normal",
      display: "swap",
    } as FontFaceDescriptors,
    testFont: "16px mono",
  },
  {
    family: "tronica-mono",
    url: "/fonts/DepartureMono-Regular.otf",
    descriptors: {
      weight: "400",
      style: "normal",
      display: "swap",
    } as FontFaceDescriptors,
    testFont: "16px tronica-mono",
  },
];

let fontsLoadedOnce = false;
let fontsLoadingPromise: Promise<void> | null = null;

function ensureFontsLoaded(): Promise<void> {
  if (fontsLoadedOnce) return Promise.resolve();
  if (fontsLoadingPromise) return fontsLoadingPromise;

  fontsLoadingPromise = (async () => {
    await Promise.all(
      FONT_DEFS.map(async (f) => {
        try {
          const face = new FontFace(f.family, `url("${f.url}")`, f.descriptors);
          const loaded = await face.load();
          document.fonts.add(loaded);
        } catch (err) {
          console.error("[ShellMedia] font load error:", f.family, err);
        }
      })
    );
    await Promise.all(
      FONT_DEFS.map(async (f) => {
        try {
          await document.fonts.load(f.testFont);
        } catch {
          // ignore
        }
      })
    );
    await document.fonts.ready;
    fontsLoadedOnce = true;
  })();

  return fontsLoadingPromise;
}

let bgmPrefetched = false;
function prefetchBgm(): void {
  if (bgmPrefetched) return;
  bgmPrefetched = true;
  void fetch(BGM_SRC, { cache: "force-cache" }).catch(() => {});
}

export function ShellMediaProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [fontsReady, setFontsReady] = useState(fontsLoadedOnce);
  const [soundEnabled, setSoundEnabledState] = useState(true);
  const soundEnabledRef = useRef(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCreatedRef = useRef(false);
  const waitingForGestureRef = useRef(false);

  const ensureAudio = useCallback(() => {
    if (audioCreatedRef.current) return audioRef.current;
    audioCreatedRef.current = true;
    const audio = new Audio(BGM_SRC);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0.35;
    audioRef.current = audio;
    return audio;
  }, []);

  const tryPlay = useCallback(async () => {
    if (!soundEnabledRef.current) return;
    const audio = ensureAudio();
    if (!audio) return;
    try {
      await audio.play();
      waitingForGestureRef.current = false;
    } catch {
      waitingForGestureRef.current = true;
    }
  }, [ensureAudio]);

  const setSoundEnabled = useCallback(
    (next: boolean) => {
      soundEnabledRef.current = next;
      setSoundEnabledState(next);
      try {
        window.localStorage.setItem(SOUND_KEY, String(next));
      } catch {
        // ignore
      }
      const audio = audioRef.current;
      if (next) {
        void tryPlay();
      } else {
        waitingForGestureRef.current = false;
        audio?.pause();
      }
    },
    [tryPlay]
  );

  useEffect(() => {
    let active = true;
    void ensureFontsLoaded().then(() => {
      if (active) setFontsReady(true);
    });
    const timer = window.setTimeout(() => {
      if (active) prefetchBgm();
    }, 2000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let stored = true;
    try {
      const raw = window.localStorage.getItem(SOUND_KEY);
      if (raw !== null) stored = raw === "true";
    } catch {
      // ignore
    }
    soundEnabledRef.current = stored;
    setSoundEnabledState(stored);
    if (!stored) return;

    waitingForGestureRef.current = true;
    const onPointerDown = () => {
      if (waitingForGestureRef.current && soundEnabledRef.current) {
        void tryPlay();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [tryPlay]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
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
      if (e.key.toLowerCase() === "s") {
        setSoundEnabled(!soundEnabledRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setSoundEnabled]);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      audio?.pause();
      audioRef.current = null;
      audioCreatedRef.current = false;
    };
  }, []);

  const value = useMemo(
    () => ({ fontsReady, soundEnabled, setSoundEnabled }),
    [fontsReady, soundEnabled, setSoundEnabled]
  );

  return (
    <ShellMediaContext.Provider value={value}>
      {children}
    </ShellMediaContext.Provider>
  );
}

export function useShellMedia(): ShellMediaContextValue {
  const ctx = useContext(ShellMediaContext);
  if (!ctx) {
    throw new Error("useShellMedia must be used within ShellMediaProvider");
  }
  return ctx;
}
