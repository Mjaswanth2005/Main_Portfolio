"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { WORK_ITEMS } from "@/lib/work-items";

const ACCESS_EVENT = "passcode-access-changed";

const PROTECTED_PATHS = WORK_ITEMS.flatMap((w) =>
  w.passcodeProtected && w.href.startsWith("/") ? [w.href] : []
);

export type AccessMap = Record<string, boolean>;

export function getLockedMap(): AccessMap {
  return Object.fromEntries(PROTECTED_PATHS.map((p) => [p, false]));
}

export function normalizeRoutePath(path: string): string {
  const t = path.trim();
  if (!t) return "/";
  return t.startsWith("/") ? t : `/${t}`;
}

export function isProtectedPath(path: string): boolean {
  return PROTECTED_PATHS.includes(normalizeRoutePath(path));
}

interface PasscodeStore {
  snapshot: AccessMap;
  listeners: Set<() => void>;
  refresh: () => Promise<void>;
}

const PasscodeAccessContext = createContext<PasscodeStore | null>(null);

async function fetchAccessMap(): Promise<AccessMap> {
  try {
    const res = await fetch("/api/passcode", { cache: "no-store" });
    return res.ok ? await res.json() : getLockedMap();
  } catch {
    return getLockedMap();
  }
}

export function emitPasscodeAccessChanged(): void {
  window.dispatchEvent(new CustomEvent(ACCESS_EVENT));
}

export async function logoutPasscodeAccess(opts?: {
  reload?: boolean;
}): Promise<boolean> {
  const res = await fetch("/api/passcode", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "logout" }),
  });
  if (!res.ok) return false;
  if (opts?.reload) window.location.reload();
  else emitPasscodeAccessChanged();
  return true;
}

export function PasscodeAccessProvider({
  initialAccess,
  children,
}: {
  initialAccess?: AccessMap;
  children: React.ReactNode;
}) {
  const storeRef = useRef<PasscodeStore | null>(null);

  if (!storeRef.current) {
    const store: PasscodeStore = {
      snapshot: initialAccess ?? getLockedMap(),
      listeners: new Set(),
      refresh: async () => {
        const next = await fetchAccessMap();
        const prev = store.snapshot;
        const same =
          Object.keys(next).length === Object.keys(prev).length &&
          Object.keys(next).every((k) => next[k] === prev[k]);
        if (!same) {
          store.snapshot = next;
          store.listeners.forEach((l) => l());
        }
      },
    };
    storeRef.current = store;
  }

  useEffect(() => {
    const store = storeRef.current!;
    void store.refresh();
    const onChanged = () => void store.refresh();
    window.addEventListener(ACCESS_EVENT, onChanged);
    return () => window.removeEventListener(ACCESS_EVENT, onChanged);
  }, []);

  return (
    <PasscodeAccessContext.Provider value={storeRef.current}>
      {children}
    </PasscodeAccessContext.Provider>
  );
}

export function usePasscodeAccessLookup(): (href: string) => boolean {
  const store = useContext(PasscodeAccessContext);
  const fallback = useMemo(() => getLockedMap(), []);

  const snapshot = useSyncExternalStore(
    (cb) => {
      if (!store) return () => {};
      store.listeners.add(cb);
      return () => store.listeners.delete(cb);
    },
    () => store?.snapshot ?? fallback,
    () => store?.snapshot ?? fallback
  );

  return useCallback(
    (href: string) => {
      if (href.startsWith("http://") || href.startsWith("https://")) {
        return true;
      }
      const norm = normalizeRoutePath(href);
      return !isProtectedPath(norm) || Boolean(snapshot[norm]);
    },
    [snapshot]
  );
}

export function usePasscodeAllowed(href: string): boolean {
  return usePasscodeAccessLookup()(href);
}
