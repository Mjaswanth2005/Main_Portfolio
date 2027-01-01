"use client";

import { forwardRef, useState } from "react";
import Link from "next/link";
import { ScrambleText } from "@/components/shell/ScrambleText";
import { scrollController } from "@/lib/scroll-store";

export const CONTACT_SECTION_ID = "contact";

const SOCIAL_LINKS = [
  { href: "https://www.linkedin.com/in/m-jaswanth", label: "LinkedIn" },
  { href: "https://github.com/Mjaswanth2005", label: "GitHub" },
];

export const Footer = forwardRef<HTMLElement>(function Footer(_, ref) {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = () => {
    void navigator.clipboard?.writeText("moodijaswanth@gmail.com").then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <footer
      id={CONTACT_SECTION_ID}
      ref={ref}
      className="z-10 relative flex flex-col justify-center p-6 lg:p-16 w-full h-dvh lg:h-screen pointer-events-none"
    >
      <div
        className="gap-2 grid grid-cols-12 font-bold text-[7.2svw] lg:text-[6svw] 2xl:text-[5svw] xl:text-[5.6svw] uppercase leading-none"
        style={{ fontVariationSettings: '"wdth" 120' }}
      >
        <ScrambleText
          text="Let's"
          className="col-span-6 md:col-span-5 xl:col-span-4 md:col-start-2 xl:col-start-3 text-left pointer-events-auto"
          startDelayMs={300}
        />
        <ScrambleText
          text="Create"
          className="col-span-6 md:col-span-5 xl:col-span-4 text-right pointer-events-auto"
          startDelayMs={300}
          reverse
        />
      </div>

      <div
        className="gap-2 grid grid-cols-12 font-bold text-[7.2svw] lg:text-[6svw] 2xl:text-[5svw] xl:text-[5.6svw] uppercase leading-none"
        style={{ fontVariationSettings: '"wdth" 120' }}
      >
        <ScrambleText
          text="Something"
          className="col-span-12 md:col-start-2 xl:col-start-3 text-left pointer-events-auto"
          startDelayMs={300}
        />
      </div>

      <div
        className="gap-2 grid grid-cols-12 font-bold text-[7.2svw] lg:text-[6svw] 2xl:text-[5svw] xl:text-[5.6svw] uppercase leading-none"
        style={{ fontVariationSettings: '"wdth" 120' }}
      >
        <ScrambleText
          text="Extraordinary"
          className="col-span-12 md:col-end-12 xl:col-end-11 text-right pointer-events-auto"
          startDelayMs={300}
          reverse
        />
      </div>

      <div className="absolute inset-0 flex flex-col justify-end px-4 lg:px-14 py-18 lg:py-24 font-mono-2 text-sm lg:text-base">
        <div className="flex lg:flex-row flex-col justify-between items-start lg:items-center gap-3 w-full">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              className="block before:absolute relative before:inset-0 p-2 lg:hover:before:border-l1 before:border-2 before:border-transparent active:before:border-l1 before:border-dotted uppercase before:content-[''] before:transition-colors before:duration-200 cursor-pointer pointer-events-auto before:pointer-events-none"
              href="mailto:moodijaswanth@gmail.com"
            >
              <ScrambleText text="moodijaswanth@gmail.com" startDelayMs={300} />
            </Link>
            <button
              type="button"
              onClick={handleCopyEmail}
              className="px-2 py-1 border border-line hover:border-l1 text-xs uppercase text-l2 hover:text-l1 transition-colors cursor-pointer pointer-events-auto"
            >
              {copied ? "Copied ✓" : "Copy"}
            </button>
          </div>

          <div className="flex flex-row items-center gap-2 lg:gap-4">
            {SOCIAL_LINKS.map(({ href, label }) => {
              const isWeb = href.startsWith("http");
              return (
                <Link
                  key={href}
                  className="block before:absolute relative before:inset-0 p-2 lg:hover:before:border-l1 before:border-2 before:border-transparent active:before:border-l1 before:border-dotted uppercase before:content-[''] before:transition-colors before:duration-200 cursor-pointer pointer-events-auto before:pointer-events-none"
                  href={href}
                  target={isWeb ? "_blank" : undefined}
                  rel={isWeb ? "noopener noreferrer" : undefined}
                >
                  <ScrambleText text={label} startDelayMs={300} />
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => scrollController.lenisScrollTo(0)}
              className="px-2 py-1 border border-line hover:border-l1 text-xs uppercase text-l1 transition-colors cursor-pointer pointer-events-auto"
            >
              Top ↑
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
});
