"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useAnimationControls } from "motion/react";
import { PASSCODE_SLOT_COUNT } from "@/lib/work-items";
import {
  emitPasscodeAccessChanged,
  isProtectedPath,
  usePasscodeAllowed,
} from "@/components/providers/PasscodeAccessProvider";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";

function decodeScope(scope: string): string {
  const decoded = decodeURIComponent(scope);
  return decoded.startsWith("/") ? decoded : `/${decoded}`;
}

function sanitizeReturnTo(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}

export function PasscodeUnlockScreen({
  scope,
  returnTo,
}: {
  scope: string;
  returnTo?: string | null;
}) {
  const scopePath = decodeScope(scope);
  const protectedRoute = isProtectedPath(scopePath);
  const dest = sanitizeReturnTo(returnTo) ?? scopePath;
  const alreadyAllowed = usePasscodeAllowed(scopePath);
  const router = useRouter();
  const { startNavigation } = useRouteTransitionController();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "success">("idle");
  const shakeControls = useAnimationControls();

  const slotCount = PASSCODE_SLOT_COUNT;
  const inputId = `passcode-${scope}`;

  useEffect(() => {
    if (!protectedRoute) return;
    if (alreadyAllowed) {
      router.refresh();
      startNavigation(dest, { replace: true });
      return;
    }
    inputRef.current?.focus();
  }, [dest, protectedRoute, alreadyAllowed, router, startNavigation]);

  if (!protectedRoute) return null;

  const handleValueChange = async (raw: string) => {
    if (!protectedRoute || status === "success") return;
    const next = raw.slice(0, slotCount);
    setCode(next);
    if (next.length === slotCount) {
      const res = await fetch("/api/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, code: next }),
      });
      if (res.ok) {
        emitPasscodeAccessChanged();
        setStatus("success");
        window.setTimeout(() => {
          router.refresh();
          startNavigation(dest, { replace: true });
        }, 600);
      } else {
        await shakeControls.start({
          x: [0, -10, 10, -8, 8, -4, 4, 0],
          transition: { duration: 0.5, ease: "easeInOut" },
        });
        setCode("");
        inputRef.current?.focus();
      }
    }
  };

  return (
    <main
      className="z-1000 fixed inset-0 flex justify-center items-center bg-b1"
      onClick={() => inputRef.current?.focus()}
    >
      <label className="sr-only" htmlFor={inputId}>
        Passcode for {scopePath}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={code}
        onChange={(e) => void handleValueChange(e.target.value)}
        className="absolute opacity-0 w-px h-px"
      />
      <div className="relative" aria-hidden="true">
        <span
          className={`-top-10 left-1/2 absolute font-mono text-sm whitespace-nowrap -translate-x-1/2 select-none transition-colors ${status === "success" ? "text-l1" : "text-l3"}`}
        >
          {status === "success" ? "Access granted" : "Please enter passcode"}
        </span>
        <motion.div className="flex gap-3" animate={shakeControls}>
          {Array.from({ length: slotCount }).map((_, idx) => {
            const filled = idx < code.length;
            const active = idx === code.length;
            return (
              <div
                key={idx}
                className="flex justify-center items-center rounded-full w-12 h-12 font-mono tabular-nums text-l1 text-lg transition-shadow duration-300 ease-66"
                style={{
                  boxShadow: `inset 0 0 0 4px ${filled || active ? "var(--label-1)" : "var(--label-3)"}`,
                }}
              >
                {filled ? (
                  code[idx]
                ) : active ? (
                  <span
                    className="block bg-l1 w-px h-5 caret-blink"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            );
          })}
        </motion.div>
      </div>
    </main>
  );
}
