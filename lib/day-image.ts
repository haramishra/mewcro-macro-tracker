import { formatDate } from "./dates";
import { leftOrOver, num } from "./format";
import type { Totals } from "./nutrition";

export type DayImage = {
  date: string;
  isToday: boolean;
  totals: Totals;
  target: number;
  maintenance: number;
  goals: Pick<Totals, "protein_g" | "carbs_g" | "fat_g" | "fiber_g">;
};

const WIDTH = 540;
const HEIGHT = 806;
const PAD = 40;
const RIGHT = WIDTH - PAD;
const INNER = WIDTH - 2 * PAD;
/** 1080 pixels wide, which stays sharp on phones and in chats. */
const SCALE = 2;

/** Draws a day's nutrition as a PNG. Colors and font come from `themed`, an element inside the card. */
export function drawDay(day: DayImage, themed: Element): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("This browser can't draw images"));
  ctx.scale(SCALE, SCALE);

  const style = getComputedStyle(themed);
  const color = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const [ink, soft] = [color("foreground"), color("muted-foreground")];

  function text(value: string, x: number, y: number, size: number, options: { weight?: number; fill?: string; align?: CanvasTextAlign } = {}) {
    const { weight = 400, fill = ink, align = "left" } = options;
    ctx!.font = `${weight} ${size}px ${style.fontFamily}`;
    ctx!.fillStyle = fill;
    ctx!.textAlign = align;
    ctx!.fillText(value, x, y);
    return ctx!.measureText(value).width;
  }
  function pill(x: number, y: number, width: number, height: number, fill: string, radius = height / 2) {
    ctx!.fillStyle = fill;
    ctx!.beginPath();
    ctx!.roundRect(x, y, width, height, Math.min(radius, width / 2));
    ctx!.fill();
  }

  ctx.fillStyle = color("card");
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawLogo(ctx, PAD, 34, 28, color("primary"), color("card"));
  text("mewcro", PAD + 36, 56, 21, { weight: 600 });
  text(formatDate(day.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), RIGHT, 56, 15, {
    fill: soft,
    align: "right",
  });
  ctx.fillStyle = ink;
  ctx.fillRect(PAD, 80, INNER, 4);

  // The calorie ring
  const { totals, target, goals } = day;
  const calories = Math.round(totals.calories);
  const [cx, cy, radius] = [WIDTH / 2, 232, 104];
  const share = target > 0 ? Math.min(1, calories / target) : 0;
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.strokeStyle = color("fill-strong");
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
  ctx.stroke();
  if (share > 0) {
    ctx.strokeStyle = color("primary");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + share * 2 * Math.PI);
    ctx.stroke();
  }
  text(num(calories), cx, cy - 2, calories > 9999 ? 48 : 58, { weight: 600, align: "center" });
  text(`of ${num(target)} kcal`, cx, cy + 25, 16, { fill: soft, align: "center" });
  text(leftOrOver(calories, target), cx, cy + 48, 16, { weight: 600, align: "center" });

  // Maintenance, eaten and deficit
  pill(PAD, 370, INNER, 74, color("fill"), 14);
  const deficit = day.maintenance - calories;
  const stats = [
    ["Maintenance", num(day.maintenance)],
    ["Eaten", num(calories)],
    [`${deficit < 0 ? "Surplus" : "Deficit"}${day.isToday ? " so far" : ""}`, num(Math.abs(deficit))],
  ];
  stats.forEach(([name, value], i) => {
    const x = PAD + (INNER / 3) * (i + 0.5);
    text(value, x, 404, 21, { weight: 600, align: "center" });
    text(name, x, 426, 13.5, { fill: soft, align: "center" });
  });

  // The four with a goal
  const rows = [
    ["Protein", "protein_g", "protein"],
    ["Carbs", "carbs_g", "carbs"],
    ["Fat", "fat_g", "fat"],
    ["Fiber", "fiber_g", "fiber"],
  ] as const;
  rows.forEach(([name, key, tone], i) => {
    const y = 488 + i * 56;
    const goal = goals[key];
    const width = text(name, PAD, y, 18, { weight: 600 });
    text(`${num(totals[key])} g`, PAD + width + 8, y, 18);
    const left = text(leftOrOver(totals[key], goal, " g"), RIGHT, y, 15, { weight: 600, align: "right" });
    text(`of ${num(goal)} g · `, RIGHT - left, y, 15, { fill: soft, align: "right" });
    pill(PAD, y + 12, INNER, 7, color("fill-strong"));
    if (goal > 0 && totals[key] > 0) pill(PAD, y + 12, INNER * Math.min(1, totals[key] / goal), 7, color(tone));
  });

  // The rest of the label
  ctx.fillStyle = color("border");
  ctx.fillRect(PAD, 704, INNER, 1);
  const rest = [
    ["Sugar", `${num(totals.sugar_g)} g`],
    ["Saturated fat", `${num(totals.saturated_fat_g)} g`],
    ["Sodium", `${num(totals.sodium_mg)} mg`],
  ];
  rest.forEach(([name, value], i) => {
    const x = PAD + (INNER / 3) * (i + 0.5);
    text(value, x, 740, 18, { weight: 600, align: "center" });
    text(name, x, 761, 13.5, { fill: soft, align: "center" });
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image came out empty"))), "image/png")
  );
}

/** The same shape as components/logo.tsx. */
function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, fill: string, hole: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 342, height / 342);
  ctx.translate(-102, -84);
  ctx.fillStyle = ctx.strokeStyle = fill;
  ctx.lineWidth = 28;
  ctx.lineJoin = "round";
  const ears = new Path2D("M128.8 247L128 104L207.3 153.5ZM383.2 247L384 104L304.7 153.5Z");
  ctx.fill(ears);
  ctx.stroke(ears);
  ctx.fill(new Path2D("M110 274a146 146 0 1 0 292 0a146 146 0 1 0 -292 0"));
  ctx.strokeStyle = hole;
  ctx.lineWidth = 36;
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.35;
  ctx.stroke(new Path2D("M172 274a84 84 0 1 0 168 0a84 84 0 1 0 -168 0"));
  ctx.globalAlpha = 1;
  ctx.stroke(new Path2D("M256 190A84 84 0 1 1 172 274"));
  ctx.restore();
}
