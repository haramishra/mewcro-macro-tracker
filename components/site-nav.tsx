"use client";

import { ChartColumn, Milk, Settings, TrendingDown, Utensils } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "./logo";
import { Segments } from "./segments";

const LINKS = [
  { href: "/", label: "Today", Icon: Utensils },
  { href: "/foods", label: "Foods", Icon: Milk },
  { href: "/progress", label: "Progress", Icon: TrendingDown },
  { href: "/trends", label: "Trends", Icon: ChartColumn },
  { href: "/settings", label: "Settings", Icon: Settings },
];

/** A floating bar at the top on wide screens, and a tab bar within thumb reach on phones. */
export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="relative z-40 mb-6 flex items-center justify-between pt-5 sm:sticky sm:top-3 sm:mt-3 sm:mb-8 sm:rounded-2xl sm:py-1.5 sm:pr-1.5 sm:pl-6 sm:floating">
      <span className="display flex items-center gap-2 text-xl leading-none">
        <LogoMark className="size-6" />
        mewcro
      </span>
      <nav
        aria-label="Main"
        className="max-sm:fixed max-sm:inset-x-4 max-sm:bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:rounded-2xl max-sm:p-1.5 max-sm:floating sm:w-120"
      >
        <Segments active={LINKS.findIndex(({ href }) => href === pathname)} count={LINKS.length} highlight="bg-fill">
          {LINKS.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="group relative flex flex-col items-center justify-center gap-0.5 rounded-control py-1.5 text-[0.6875rem] font-medium tracking-[0.01em] transition-[scale,opacity] duration-150 active:scale-95 active:opacity-70 aria-[current=page]:font-semibold motion-reduce:active:scale-100 sm:h-10 sm:py-0 sm:text-[0.9375rem] sm:tracking-normal"
            >
              <Icon aria-hidden className="size-5 group-aria-[current=page]:text-primary sm:hidden" />
              {label}
            </Link>
          ))}
        </Segments>
      </nav>
    </header>
  );
}
