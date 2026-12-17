"use client";

import { useSyncExternalStore } from "react";

interface BrandItem {
  brand: string;
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    brands?: BrandItem[];
  };
}

function detectBrowserName(): string {
  if (typeof navigator === "undefined") return "Unknown";
  const ua = navigator.userAgent;
  const brands: BrandItem[] = Array.isArray(
    (navigator as NavigatorWithUAData).userAgentData?.brands
  )
    ? (navigator as NavigatorWithUAData).userAgentData!.brands!
    : [];

  const brandPatterns = [
    /Microsoft Edge/i,
    /Opera/i,
    /Brave/i,
    /Arc/i,
    /Vivaldi/i,
    /Samsung Internet/i,
    /Yandex/i,
    /Firefox/i,
    /Google Chrome/i,
    /Chromium/i,
    /Safari/i,
  ];

  for (const re of brandPatterns) {
    const match = brands.find((b) => re.test(b.brand));
    if (match?.brand) return match.brand;
  }

  if (/Edg\//.test(ua)) return "Microsoft Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/Brave\//.test(ua)) return "Brave";
  if (/Arc\//.test(ua)) return "Arc";
  if (/Vivaldi\//.test(ua)) return "Vivaldi";
  if (/SamsungBrowser\//.test(ua)) return "Samsung Internet";
  if (/YaBrowser\//.test(ua)) return "Yandex Browser";
  if (/Firefox\/|FxiOS\//.test(ua)) return "Firefox";
  if (/Chrome\/|CriOS\//.test(ua)) return "Google Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Unknown";
}

const emptySubscribe = () => () => {};
const getServerBrowser = () => "Unknown";

export function useBrowserName(): string {
  return useSyncExternalStore(
    emptySubscribe,
    detectBrowserName,
    getServerBrowser
  );
}
