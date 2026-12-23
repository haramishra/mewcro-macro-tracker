import { cn } from "@/lib/utils";

/** A cat face. Same shape as app/icon.svg. Decorative, so always pair it with the name. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="104 88 304 332" aria-hidden className={cn("text-primary", className)} strokeLinejoin="round">
      <path d="M136.7 248.6L134 108L210.3 160.9ZM375.3 248.6L378 108L301.7 160.9Z" fill="currentColor" stroke="currentColor" strokeWidth="28" />
      <circle cx="256" cy="274" r="145" fill="currentColor" />
      <g className="fill-card">
        <ellipse cx="198" cy="256" rx="20" ry="28" />
        <ellipse cx="314" cy="256" rx="20" ry="28" />
      </g>
      <path d="M218 294q9.5 19 19 19t19 -19q9.5 19 19 19t19 -19" className="fill-none stroke-card" strokeWidth="14" strokeLinecap="round" />
    </svg>
  );
}
