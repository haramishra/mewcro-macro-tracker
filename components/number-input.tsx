"use client";

import { useState, type ComponentProps } from "react";

/**
 * A number field that keeps what is being typed ("", "1.") as text and reports
 * every valid number. Leaving it empty puts the last number back.
 */
export function NumberInput({
  value,
  onValue,
  ...props
}: { value: number; onValue: (value: number) => void } & Omit<ComponentProps<"input">, "value" | "onChange">) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      {...props}
      value={text ?? String(value)}
      onFocus={(event) => {
        setText(String(value));
        event.target.select();
      }}
      onBlur={() => setText(null)}
      onChange={(event) => {
        const next = event.target.value.replace(",", ".");
        if (!/^\d*\.?\d*$/.test(next)) return;
        setText(next);
        if (/\d/.test(next)) onValue(Number(next));
      }}
    />
  );
}
