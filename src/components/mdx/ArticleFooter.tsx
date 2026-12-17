"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ScrambleText } from "@/components/shell/ScrambleText";
import {
  DOTTED_DEFAULT,
  TransitionLink,
} from "@/components/shell/TransitionLink";
import { PENDING_SCROLL_ANCHOR_SESSION_KEY } from "@/components/shell/Header";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";
import { SELECTED_WORK_SECTION_ID } from "@/components/home/SelectedWork";
import { CONTACT_SECTION_ID } from "@/components/shell/Footer";
import { scrollController } from "@/lib/scroll-store";
import { useViewport } from "@/lib/viewport-store";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const EXTERNAL_LINKS = [
  { href: "mailto:moodijaswanth@gmail.com", label: "Email" },
  { href: "https://github.com/Mjaswanth2005", label: "GitHub" },
  { href: "https://www.linkedin.com/in/m-jaswanth", label: "LinkedIn" },
];

function formatDate(raw: string): string {
  const trimmed = raw.trim();
  let date: Date | null = null;
  if (/^\d{8}$/.test(trimmed)) {
    const y = Number(trimmed.slice(0, 4));
    const m = Number(trimmed.slice(4, 6)) - 1;
    const d = Number(trimmed.slice(6, 8));
    const check = new Date(y, m, d);
    if (
      check.getFullYear() === y &&
      check.getMonth() === m &&
      check.getDate() === d
    ) {
      date = check;
    }
  } else {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (iso) {
      const y = Number(iso[1]);
      const m = Number(iso[2]) - 1;
      const d = Number(iso[3]);
      const check = new Date(y, m, d);
      if (
        check.getFullYear() === y &&
        check.getMonth() === m &&
        check.getDate() === d
      ) {
        date = check;
      }
    } else {
      const parsed = Date.parse(trimmed);
      if (!Number.isNaN(parsed)) date = new Date(parsed);
    }
  }
  if (!date) return trimmed;
  return `${MONTHS[date.getMonth()]} ${String(date.getDate()).padStart(2, "0")}, ${date.getFullYear()}`;
}

function MetadataField({
  label,
  value,
  startDelayMs = 300,
}: {
  label: string;
  value: string;
  startDelayMs?: number;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="font-sans font-semibold text-l1 text-sm">{label}</dt>
      <dd>
        <ScrambleText
          text={value}
          className="font-mono tabular-nums text-l2 text-sm"
          startDelayMs={startDelayMs}
          scrambleColors={false}
        />
      </dd>
    </div>
  );
}

const FOOTER_LINK_CLASS = `${DOTTED_DEFAULT} inline-block -mx-1 px-1 py-0.5 text-l2 lg:hover:text-l1 text-sm transition-colors`;

function FooterExternalLink({
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode }) {
  return (
    <a {...rest} className={FOOTER_LINK_CLASS}>
      {children}
    </a>
  );
}

function FooterActionButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${FOOTER_LINK_CLASS} text-left cursor-pointer`}
    >
      {children}
    </button>
  );
}

export function ArticleFooter({ updated }: { updated?: string }) {
  const { width, height } = useViewport();
  const pathname = usePathname();
  const { startNavigation } = useRouteTransitionController();
  const footerRef = useRef<HTMLElement | null>(null);
  const [charCount, setCharCount] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = footerRef.current;
    const article = el?.closest("[data-mdx-article]");
    if (article && article instanceof HTMLElement) {
      const clone = article.cloneNode(true) as HTMLElement;
      clone.querySelector("[data-mdx-footer]")?.remove();
      setCharCount([...(clone.textContent ?? "").trim()].length);
    }
  }, [pathname]);

  const navigateHomeAnchor = (anchor: string) => {
    if (pathname === "/") {
      scrollController.lenisScrollTo(anchor);
      return;
    }
    sessionStorage.setItem(PENDING_SCROLL_ANCHOR_SESSION_KEY, anchor);
    startNavigation("/");
  };

  const formattedChars =
    charCount !== null ? charCount.toLocaleString("en-US") : "—";

  return (
    <footer
      ref={footerRef}
      data-mdx-footer="true"
      className="bg-[rgba(var(--label-d),0.03)] mt-16 p-4 lg:p-6 rounded-xl"
    >
      <div className="mb-5 font-sans font-semibold text-l1 text-base">
        Metadata
      </div>
      <dl className="gap-x-6 gap-y-6 grid grid-cols-2 lg:grid-cols-3">
        <MetadataField
          label="Last Updated"
          value={updated ? formatDate(updated) : "—"}
          startDelayMs={300}
        />
        <MetadataField
          label="Dimensions"
          value={`${width}×${height}`}
          startDelayMs={360}
        />
        <MetadataField
          label="Characters"
          value={formattedChars}
          startDelayMs={420}
        />
      </dl>
      <div className="my-6 border-line border-t border-dashed" />
      <div className="gap-x-6 gap-y-4 grid grid-cols-2 lg:grid-cols-3">
        <div className="hidden lg:block font-sans font-semibold text-l1 text-sm">
          Links
        </div>
        <div className="flex flex-col items-start gap-1 font-mono">
          <TransitionLink href="/" className={FOOTER_LINK_CLASS}>
            <ScrambleText text="Home" startDelayMs={300} scrambleColors={false} />
          </TransitionLink>
          <FooterActionButton
            onClick={() => navigateHomeAnchor(`#${SELECTED_WORK_SECTION_ID}`)}
          >
            <ScrambleText text="Work" startDelayMs={300} scrambleColors={false} />
          </FooterActionButton>
          <FooterActionButton
            onClick={() => navigateHomeAnchor(`#${CONTACT_SECTION_ID}`)}
          >
            <ScrambleText
              text="Contact"
              startDelayMs={300}
              scrambleColors={false}
            />
          </FooterActionButton>
        </div>
        <div className="flex flex-col items-start gap-1 font-mono">
          {EXTERNAL_LINKS.map(({ href, label }) => (
            <FooterExternalLink
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ScrambleText
                text={label}
                startDelayMs={300}
                scrambleColors={false}
              />
            </FooterExternalLink>
          ))}
        </div>
      </div>
    </footer>
  );
}
