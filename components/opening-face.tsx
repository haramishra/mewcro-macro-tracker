import { LogoMark } from "./logo";

/** The logo and a line of text, in the middle of a screen of water. */
export function OpeningFace({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center ${className}`}>
      <span className="grid size-24 place-items-center rounded-3xl bg-card">
        <LogoMark className="size-14" />
      </span>
      <p className="display max-w-md text-2xl leading-tight text-balance sm:text-3xl">{text}</p>
    </div>
  );
}
