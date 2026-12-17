"use client";

import Link from "next/link";
import type { ComponentProps, CSSProperties, MouseEventHandler } from "react";
import { usePathname } from "next/navigation";
import { useRouteTransitionController } from "@/components/providers/FullscreenTransitionProvider";
import { scrollController } from "@/lib/scroll-store";

export const DOTTED_DEFAULT =
  "relative before:content-[''] before:absolute before:inset-0 before:border-2 before:border-dotted before:border-transparent before:pointer-events-none before:transition-colors before:duration-200 lg:hover:before:border-l1";

export const DOTTED_WHITE =
  "relative before:content-[''] before:absolute before:inset-0 before:border-2 before:border-dotted before:border-transparent before:pointer-events-none before:transition-colors before:duration-200 lg:hover:before:border-white";

export const DOTTED_ACTIVE_DEFAULT = "before:border-b-l1";
export const DOTTED_ACTIVE_WHITE = "before:border-b-white";

export interface TransitionLinkProps extends ComponentProps<typeof Link> {
  dotted?: boolean;
  dottedTone?: "default" | "white";
  useActiveClass?: boolean;
  activeClass?: string;
  style?: CSSProperties;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

export function TransitionLink({
  href,
  children,
  className,
  dotted = false,
  dottedTone = "default",
  useActiveClass = false,
  activeClass,
  style,
  onClick,
  ...rest
}: TransitionLinkProps) {
  const { startNavigation } = useRouteTransitionController();
  const pathname = usePathname();
  const targetStr =
    typeof href === "string" ? href : (href as { pathname?: string })?.pathname || "";

  const baseClass = dottedTone === "white" ? DOTTED_WHITE : DOTTED_DEFAULT;
  const activeBorder =
    dottedTone === "white" ? DOTTED_ACTIVE_WHITE : DOTTED_ACTIVE_DEFAULT;

  const combinedClass = [
    dotted && baseClass,
    dotted &&
      targetStr === pathname &&
      useActiveClass &&
      (activeClass !== undefined ? activeClass : activeBorder),
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Link
      href={href}
      className={combinedClass}
      style={style}
      onClick={(e) => {
        onClick?.(e);
        if (
          !e.defaultPrevented &&
          e.button === 0 &&
          !(e.metaKey || e.altKey || e.ctrlKey || e.shiftKey)
        ) {
          e.preventDefault();
          if (targetStr) {
            if (targetStr === pathname) {
              scrollController.lenisScrollTo(0);
              return;
            }
            startNavigation(targetStr);
          }
        }
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
