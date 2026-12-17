"use client";

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";

interface PointerContextValue {
  uvRef: RefObject<{ x: number; y: number }>;
  insideRef: RefObject<boolean>;
}

const PointerContext = createContext<PointerContextValue | null>(null);

export function PointerProvider({ children }: { children: React.ReactNode }) {
  const uvRef = useRef({ x: 0.5, y: 0.5 });
  const insideRef = useRef(false);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      uvRef.current.x = Math.min(1, Math.max(0, e.clientX / w));
      uvRef.current.y = Math.min(1, Math.max(0, 1 - e.clientY / h));
      insideRef.current = true;
    };
    const onPointerLeave = () => {
      insideRef.current = false;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, {
      passive: true,
    });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  const value = useMemo(() => ({ uvRef, insideRef }), []);

  return (
    <PointerContext.Provider value={value}>{children}</PointerContext.Provider>
  );
}

export function usePointerPosition(): PointerContextValue {
  const ctx = useContext(PointerContext);
  if (!ctx) {
    throw new Error("usePointerPosition must be used within PointerProvider");
  }
  return ctx;
}
