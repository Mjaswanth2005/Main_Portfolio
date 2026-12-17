"use client";

import { useEffect, useState } from "react";

const FALLBACK_TEMP = "30";
const CACHE_TTL_MS = 10 * 60 * 1000;

let cachedTemp: string | null = null;
let cachedAt = 0;

/**
 * Fetches live Chennai temperature from the keyless Open-Meteo API
 * with an in-memory cache and static fallback ("30").
 */
export function useShanghaiWeather(): { temp: string } {
  const [temp, setTemp] = useState<string>(cachedTemp ?? FALLBACK_TEMP);

  useEffect(() => {
    const now = Date.now();
    if (cachedTemp !== null && now - cachedAt < CACHE_TTL_MS) {
      setTemp(cachedTemp);
      return;
    }

    const controller = new AbortController();

    fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=13.0827&longitude=80.2707&current=temperature_2m",
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const val = data?.current?.temperature_2m;
        if (typeof val === "number" && Number.isFinite(val)) {
          const rounded = String(Math.round(val));
          cachedTemp = rounded;
          cachedAt = Date.now();
          setTemp(rounded);
        }
      })
      .catch(() => {
        // Keep static fallback if offline or aborted
      });

    return () => controller.abort();
  }, []);

  return { temp };
}
