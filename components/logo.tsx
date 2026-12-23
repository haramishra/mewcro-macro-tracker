import { cn } from "@/lib/utils";

/** The calorie ring inside a cat's head. Same shape as app/icon.svg. Decorative, so always pair it with the name. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="102 84 308 342" aria-hidden className={cn("text-primary", className)}>
      <path d="M128.8 247L128 104L207.3 153.5ZM383.2 247L384 104L304.7 153.5Z" fill="currentColor" stroke="currentColor" strokeWidth="28" strokeLinejoin="round" />
      <circle cx="256" cy="274" r="146" fill="currentColor" />
      <g className="fill-none stroke-card" strokeWidth="36">
        <circle cx="256" cy="274" r="84" strokeOpacity="0.35" />
        <path d="M256 190A84 84 0 1 1 172 274" strokeLinecap="round" />
      </g>
    </svg>
  );
}
