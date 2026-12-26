/** 1850 -> "1,850". Never prints "-0". */
export function num(value: number, digits = 0): string {
  const text = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(value));
  const isZero = Number(text.replace(/,/g, "")) === 0;
  return value < 0 && !isZero ? `\u2212${text}` : text;
}

/** Same as num, with a plus sign on positive values. */
export function signed(value: number, digits = 0): string {
  const text = num(value, digits);
  return value > 0 && Number(text.replace(/,/g, "")) !== 0 ? `+${text}` : text;
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** "66 g left" or "12 g over". */
export function leftOrOver(value: number, target: number, unit = ""): string {
  const left = Math.round(target) - Math.round(value);
  return left >= 0 ? `${num(left)}${unit} left` : `${num(-left)}${unit} over`;
}
