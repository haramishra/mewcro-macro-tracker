import { cn } from "@/lib/utils";

/** The calorie ring with cat ears. Same shape as app/icon.svg. Decorative, so always pair it with the name. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="104 88 304 332" aria-hidden className={cn("text-primary", className)} stroke="currentColor" strokeLinejoin="round">
      <path d="M136.7 248.6L134 108L210.3 160.9ZM375.3 248.6L378 108L301.7 160.9Z" fill="currentColor" strokeWidth="28" />
      <circle cx="256" cy="274" r="122" className="fill-card" strokeWidth="46" />
    </svg>
  );
}
