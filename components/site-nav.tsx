"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/progress", label: "Progress" },
  { href: "/trends", label: "Trends" },
  { href: "/settings", label: "Settings" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 border-b-8 border-primary pt-4 pb-2">
      <span className="display text-2xl leading-none max-sm:mb-2">mewcro</span>
      <nav aria-label="Main" className="flex w-full justify-between gap-x-5 sm:w-auto">
        {LINKS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className="py-1 underline-offset-4 hover:underline aria-[current=page]:font-bold aria-[current=page]:underline aria-[current=page]:decoration-primary aria-[current=page]:decoration-4"
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
