"use client";

import { ChartColumn, Milk, Settings, TrendingDown, Utensils } from "lucide-react";
import { usePathname } from "next/navigation";
import { HereLink } from "./here-link";
import { LogoMark } from "./logo";
import { Segments } from "./segments";

const LINKS = [
  { href: "/", label: "Today", Icon: Utensils },
  { href: "/progress", label: "Deficit", Icon: TrendingDown },
  { href: "/trends", label: "Trends", Icon: ChartColumn },
  { href: "/foods", label: "Foods", Icon: Milk },
  { href: "/settings", label: "Settings", Icon: Settings },
];

/** A bar along the top on wide screens, and a tab bar within thumb reach on phones. */
export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="relative z-40 bg-page sm:sticky sm:top-0" style={{ viewTransitionName: "site-header" }}>
      <div className="wrap flex h-14 items-center justify-between sm:h-18">
        <span className="display flex items-center gap-2 text-xl leading-none sm:text-2xl">
          <LogoMark className="size-6 sm:size-7" />
          mewcro
        </span>
        <nav
          aria-label="Main"
          className="max-sm:fixed max-sm:inset-x-4 max-sm:bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:rounded-3xl max-sm:p-1.5 max-sm:bar sm:w-120"
          style={{ viewTransitionName: "site-nav" }}
        >
          <Segments
            active={LINKS.findIndex(({ href }) => href === pathname)}
            count={LINKS.length}
            highlight="rounded-full! max-sm:rounded-[1.125rem]! bg-fill-strong"
          >
            {LINKS.map(({ href, label, Icon }) => (
              <HereLink
                key={href}
                href={href}
                transitionTypes={["screen"]}
                aria-current={pathname === href ? "page" : undefined}
                className="segment flex flex-col items-center justify-center gap-0.5 py-1.5 text-[0.6875rem] tracking-[0.01em] sm:h-10 sm:py-0 sm:text-base sm:tracking-normal"
              >
                <Icon aria-hidden className="size-5 sm:hidden" />
                {label}
              </HereLink>
            ))}
          </Segments>
        </nav>
      </div>
    </header>
  );
}
