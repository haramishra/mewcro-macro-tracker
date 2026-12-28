"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * A link that changes the address without asking the server when it leads to the screen that is
 * already open, such as another day on Today. To any other screen it's a normal link.
 */
export function HereLink({ href, scroll = true, ...props }: ComponentProps<typeof Link> & { href: string }) {
  return (
    <Link
      {...props}
      href={href}
      scroll={scroll}
      onNavigate={(event) => {
        if (new URL(href, window.location.href).pathname !== window.location.pathname) return;
        event.preventDefault();
        window.history.pushState(null, "", href);
        if (scroll) window.scrollTo(0, 0);
      }}
    />
  );
}
