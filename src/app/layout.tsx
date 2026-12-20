import type { Metadata } from "next";
import "./globals.css";
import { ThemeModeProvider } from "@/components/providers/ThemeModeProvider";
import { ShellMediaProvider } from "@/components/providers/ShellMediaProvider";
import { PointerProvider } from "@/components/providers/PointerProvider";
import { PasscodeAccessProvider } from "@/components/providers/PasscodeAccessProvider";
import { FullscreenTransitionProvider } from "@/components/providers/FullscreenTransitionProvider";
import { FontsGate, LenisShell } from "@/components/shell/LenisShell";
import Header from "@/components/shell/Header";
import FullscreenDotTransition from "@/components/shell/FullscreenDotTransition";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  title: "JASWANTH©2026",
  description: "Cloud, DevOps & Agentic AI Engineer © 2026",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon.png", sizes: "512x512", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://api.open-meteo.com" />
        <link rel="dns-prefetch" href="https://api.open-meteo.com" />
        <link
          rel="preload"
          href="/fonts/GeistMono[wght].ttf"
          as="font"
          type="font/ttf"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/DepartureMono-Regular.otf"
          as="font"
          type="font/otf"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <ThemeModeProvider>
          <ShellMediaProvider>
            <PointerProvider>
              <PasscodeAccessProvider>
                <FullscreenTransitionProvider>
                  <FontsGate>
                    <Header />
                    <LenisShell>{children}</LenisShell>
                  </FontsGate>
                  <FullscreenDotTransition />
                </FullscreenTransitionProvider>
              </PasscodeAccessProvider>
            </PointerProvider>
          </ShellMediaProvider>
        </ThemeModeProvider>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
