import { useId, type ComponentProps, type ReactNode } from "react";

/** A labelled input with an optional unit, hint and error. */
export function Field({
  label,
  unit,
  hint,
  error,
  className,
  ...input
}: { label: string; unit?: string; hint?: ReactNode; error?: string } & ComponentProps<"input">) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          className="field"
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          {...input}
        />
        {unit && <span className="text-sm whitespace-nowrap text-soft">{unit}</span>}
      </div>
      {note && (
        <p id={`${id}-note`} className={error ? "mt-1.5 text-sm font-medium text-destructive" : "mt-1.5 text-sm text-soft"}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Something that went wrong, announced to screen readers. */
export function Problem({ children }: { children?: ReactNode }) {
  return (
    <div role="alert" className="not-empty:mb-3">
      {children && <p className="rounded-control bg-destructive/8 px-3 py-2 text-sm font-medium text-destructive">{children}</p>}
    </div>
  );
}
