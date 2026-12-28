import { formatDate } from "./dates";
import { dayGap } from "./deficit";
import { leftOrOver, num } from "./format";
import type { Totals } from "./nutrition";

export type DayImage = {
  date: string;
  isToday: boolean;
  totals: Totals;
  planned: number;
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

  const { totals, target, goals, maintenance } = day;
  const calories = Math.round(totals.calories);
  // Only days with meals have a button to save them.
  const gap = dayGap({ eaten: calories, logged: true, isToday: day.isToday, maintenance, planned: day.planned });
  const [page, red] = [color("background"), color("primary")];

  ctx.fillStyle = page;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawLogo(ctx, PAD, 26, 28, red, page);
  text("mewcro", PAD + 36, 48, 21, { weight: 600 });
  text(formatDate(day.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), RIGHT, 48, 15, {
    fill: soft,
    align: "right",
  });

  // The same picture as components/gap-field.tsx: red from maintenance down to what was eaten, and the same words.
  const [top, bottom] = [76, 440];
  const surface = bottom - (bottom - top) * gap.level;
  ctx.fillStyle = red;
  ctx.fillRect(0, top, WIDTH, surface - top);
  ctx.fillStyle = gap.kind === "surplus" ? ink : color(gap.kind === "over" ? "over" : "food");
  ctx.fillRect(0, surface, WIDTH, bottom - surface);
  /** Everything written on it, once in the colors above the surface and once in those below. */
  function face(fill: string, from: number, to: number) {
    ctx!.save();
    ctx!.beginPath();
    ctx!.rect(0, from, WIDTH, to - from);
    ctx!.clip();
    text(num(gap.figure ?? 0), PAD - 5, top + 128, 138, { weight: 600, fill });
    text(gap.label, PAD, top + 176, 25, { weight: 600, fill });
    text("Maintenance", RIGHT, top + 24, 14, { fill, align: "right" });
    text(num(maintenance), RIGHT, top + 43, 16, { weight: 600, fill, align: "right" });
    if (day.planned > 0) {
      const line = top + (bottom - top) * (day.planned / maintenance);
      ctx!.fillStyle = fill;
      ctx!.fillRect(RIGHT - 92, line, 92, 2);
      text("Target", RIGHT, line + 19, 14, { fill, align: "right" });
      text(num(target), RIGHT, line + 38, 16, { weight: 600, fill, align: "right" });
    }
    const width = text(num(calories), PAD - 2, bottom - 14, 46, { weight: 600, fill });
    text("kcal eaten", PAD + width + 8, bottom - 14, 17, { fill });
    ctx!.restore();
  }
  face(color("primary-foreground"), top, surface);
  face(gap.kind === "surplus" ? page : ink, surface, bottom);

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
