"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";
import { formatDate, shortDate } from "@/lib/dates";
import { num, signed } from "@/lib/format";
import { macroCalories, type Totals } from "@/lib/nutrition";

const INK = "var(--foreground)";
const SOFT = "var(--muted-foreground)";
const FAINT = "var(--border)";
const PAGE = "var(--background)";
/** The deficit, and nothing else. */
const DEFICIT = "var(--primary)";
const FOOD = "var(--food)";

export type ChartDay = { date: string; isToday: boolean } & Partial<Totals>;

const xAxis = (days: number) => ({
  dataKey: "date",
  height: 22,
  tickLine: false,
  axisLine: { stroke: FAINT },
  tick: { fill: SOFT, fontSize: 12 },
  minTickGap: 24,
  tickFormatter: (date: string) =>
    formatDate(date, days <= 8 ? { weekday: "short" } : { day: "numeric", month: "short" }),
});
const yAxis = {
  // Fits "−1,000". Any narrower cuts off the minus sign.
  width: 48,
  tickLine: false,
  axisLine: false,
  tick: { fill: SOFT, fontSize: 12 },
  tickFormatter: (value: number) => num(value),
};
/** Round axis steps (1, 2 or 5 times a power of ten) covering min to max. */
function scale(min: number, max: number, minStep = 1) {
  const rough = Math.max(minStep, (max - min) / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough)!;
  const from = Math.floor(min / step);
  const ticks = Array.from({ length: Math.ceil(max / step) - from + 1 }, (_, i) => (from + i) * step);
  return { ticks, domain: [ticks[0], ticks.at(-1)!] };
}

const grid = <CartesianGrid vertical={false} stroke={FAINT} />;
const chart = (height: number) => ({
  maxBarSize: 48,
  responsive: true,
  style: { width: "100%", height },
  margin: { top: 8, right: 4, bottom: 0, left: 0 },
});

/** A softly rounded bar that grows from the axis. A day that isn't finished or doesn't count is lighter. */
function DayBar({ x, y, width, height, fill, payload, index = 0, faint }: BarShapeProps & { faint?: boolean }) {
  const top = Math.min(Number(y), Number(y) + Number(height));
  const w = Math.max(0, Number(width));
  const h = Math.abs(Number(height));
  return (
    <rect
      className={Number(height) < 0 ? "sink" : "rise"}
      style={{ animationDelay: `${Math.min(index * 14, 700)}ms` }}
      x={Number(x)}
      y={top}
      width={w}
      height={h}
      rx={Math.min(5, w / 3, h / 2)}
      fill={fill}
      fillOpacity={faint || (payload as ChartDay).isToday ? 0.35 : 1}
    />
  );
}

/** The same bar with a sliver of space between stacked parts. */
const StackedBar = (props: BarShapeProps & { faint?: boolean }) => <DayBar {...props} height={Math.max(0, Number(props.height) - 1.5)} />;

/** A casing in the page color keeps the line visible where it crosses bars. */
const levelLine = (y: number) => [
  <ReferenceLine key="casing" y={y} stroke={PAGE} strokeWidth={4} zIndex={500} />,
  <ReferenceLine key="line" y={y} stroke={INK} strokeWidth={2} zIndex={501} />,
];

type TooltipState<T> = { active?: boolean; payload?: readonly { payload?: T }[] };

function tooltip<T extends { date: string; isToday?: boolean }>(lines: (day: T) => ReactNode[]) {
  function Content({ active, payload }: TooltipState<T>) {
    const day = payload?.[0]?.payload;
    if (!active || !day) return null;
    return (
      <div className="floating rounded-xl px-3 py-2 text-sm leading-snug">
        <p className="font-semibold">
          {shortDate(day.date)}
          {day.isToday && ", so far"}
        </p>
        {lines(day).map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    );
  }
  return (
    <Tooltip
      content={(state) => <Content {...(state as unknown as TooltipState<T>)} />}
      cursor={{ fill: FAINT, fillOpacity: 0.5, stroke: "none" }}
      isAnimationActive={false}
    />
  );
}

export function ChartSection({ title, keys, children }: { title: string; keys?: ReactNode; children: ReactNode }) {
  return (
    <figure>
      <figcaption className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="title">{title}</h2>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">{keys}</span>
      </figcaption>
      {children}
    </figure>
  );
}

/** One entry of a chart key: a mark and its name. */
export function Key({ mark, children }: { mark: "line" | "trend" | "thin" | "dashed" | "dot" | string; children: ReactNode }) {
  const lines: Record<string, string> = {
    line: "h-0.5 w-5 bg-ink",
    trend: "h-0.5 w-5 bg-primary",
    thin: "h-0.5 w-5 bg-soft/60",
    dashed: "w-5 border-t-2 border-dashed border-soft",
    dot: "size-2 rounded-full bg-soft/50",
  };
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`inline-block ${lines[mark] ?? `size-2 rounded-full ${mark}`}`} />
      {children}
    </span>
  );
}

const COLORS = { protein_g: "var(--protein)", fiber_g: "var(--fiber)" };

export function DailyBars({
  data,
  nutrient,
  name,
  target,
  height = 220,
}: {
  data: ChartDay[];
  nutrient: keyof typeof COLORS;
  name: string;
  target: number;
  height?: number;
}) {
  return (
    <BarChart data={data} barCategoryGap="18%" {...chart(height)}>
      {grid}
      <XAxis {...xAxis(data.length)} />
      <YAxis {...yAxis} {...scale(0, Math.max(target, ...data.map((day) => day[nutrient] ?? 0)))} />
      {tooltip<ChartDay>((day) =>
        day[nutrient] === undefined ? ["Nothing logged"] : [`${name} ${num(day[nutrient])} g`, `Target ${num(target)} g`]
      )}
      <Bar dataKey={nutrient} fill={COLORS[nutrient]} shape={DayBar} isAnimationActive={false} />
      {levelLine(target)}
    </BarChart>
  );
}

/** Calories eaten with the deficit stacked on top, up to maintenance. A surplus goes past it. */
export function GapBars({ data, maintenance, target }: { data: ChartDay[]; maintenance: number; target: number }) {
  const days = data.map((day) => {
    if (day.calories === undefined) return day;
    const gap = maintenance - day.calories;
    return { ...day, food: Math.min(day.calories, maintenance), deficit: Math.max(0, gap), surplus: Math.max(0, -gap) };
  });
  const bar = { stackId: "day", isAnimationActive: false };
  // The same cut-off as usableDays.
  const Part = (props: BarShapeProps) => (
    <StackedBar {...props} faint={((props.payload as ChartDay).calories ?? 0) < 0.5 * maintenance} />
  );
  return (
    <BarChart data={days} barCategoryGap="18%" {...chart(340)}>
      {grid}
      <XAxis {...xAxis(data.length)} />
      <YAxis {...yAxis} {...scale(0, Math.max(maintenance, ...data.map((day) => day.calories ?? 0)))} />
      {tooltip<ChartDay>((day) => {
        if (day.calories === undefined) return ["Nothing logged"];
        const gap = Math.round(maintenance - day.calories);
        return [`Eaten ${num(day.calories)} kcal`, `${gap < 0 ? "Surplus" : "Deficit"} ${num(Math.abs(gap))} kcal`];
      })}
      <Bar dataKey="food" fill={FOOD} shape={Part} {...bar} />
      <Bar dataKey="deficit" fill={DEFICIT} shape={Part} {...bar} />
      <Bar dataKey="surplus" fill={INK} shape={Part} {...bar} />
      {levelLine(target)}
    </BarChart>
  );
}

export function MacroBars({ data, height = 260 }: { data: ChartDay[]; height?: number }) {
  const calories = data.map((day) => (day.protein_g === undefined ? null : macroCalories(day as Totals)));
  const days = data.map((day, i) => ({ ...day, ...calories[i] }));
  const totals = calories.map((c) => (c ? c.protein + c.carbs + c.fat : 0));
  const bar = { stackId: "macros", shape: StackedBar, isAnimationActive: false };
  return (
    <BarChart data={days} barCategoryGap="18%" {...chart(height)}>
      {grid}
      <XAxis {...xAxis(data.length)} />
      <YAxis {...yAxis} {...scale(0, Math.max(1, ...totals))} />
      {tooltip<ChartDay>((day) =>
        day.protein_g === undefined
          ? ["Nothing logged"]
          : [`Protein ${num(day.protein_g)} g`, `Carbs ${num(day.carbs_g!)} g`, `Fat ${num(day.fat_g!)} g`]
      )}
      <Bar dataKey="protein" fill="var(--protein)" {...bar} />
      <Bar dataKey="carbs" fill="var(--carbs)" {...bar} />
      <Bar dataKey="fat" fill="var(--fat)" {...bar} />
    </BarChart>
  );
}

export type DeficitDay = { date: string; deficit: number | null };

export function DeficitBars({ data, planned }: { data: DeficitDay[]; planned: number }) {
  const values = data.map((day) => day.deficit ?? 0);
  return (
    <BarChart data={data} barCategoryGap="18%" {...chart(360)}>
      {grid}
      <XAxis {...xAxis(data.length)} axisLine={false} />
      <YAxis {...yAxis} {...scale(Math.min(0, ...values), Math.max(planned, ...values))} />
      {tooltip<DeficitDay>(({ deficit }) =>
        deficit === null
          ? ["Not counted"]
          : [`${deficit < 0 ? "Surplus" : "Deficit"} ${num(Math.abs(deficit))}`, `Planned ${num(planned)}`]
      )}
      <Bar
        dataKey="deficit"
        fill={DEFICIT}
        shape={(props: BarShapeProps) => (
          <DayBar {...props} fill={((props.payload as DeficitDay).deficit ?? 0) < 0 ? INK : DEFICIT} />
        )}
        isAnimationActive={false}
      />
      <ReferenceLine y={0} stroke={SOFT} zIndex={500} />
      {levelLine(planned)}
    </BarChart>
  );
}

export type ChangeDay = { date: string; kg: number };

export function ChangeChart({ data }: { data: ChangeDay[] }) {
  const values = data.map((day) => day.kg);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const room = min === max ? 0.1 : 0;
  return (
    <ComposedChart data={data} className="trace" {...chart(320)}>
      {grid}
      <XAxis {...xAxis(data.length)} axisLine={false} />
      <YAxis {...yAxis} {...scale(min - room, max + room, 0.1)} tickFormatter={(value: number) => signed(value, 1)} />
      {tooltip<ChangeDay>((day) => [`Estimated ${signed(day.kg, 1)} kg`])}
      <ReferenceLine y={0} stroke={SOFT} />
      <Line
        dataKey="kg"
        type="linear"
        pathLength={1}
        stroke={DEFICIT}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
        dot={false}
        activeDot={false}
        isAnimationActive={false}
      />
    </ComposedChart>
  );
}

export type WeightDay = { date: string; weight: number | null; trend: number | null; planned: number | null };

export function WeightChart({ data, goalKg }: { data: WeightDay[]; goalKg: number }) {
  const values = data.flatMap((d) => [d.weight, d.trend, d.planned]).filter((v) => v !== null);
  const single = data.filter((d) => d.trend !== null).length === 1;
  const line = { isAnimationActive: false, activeDot: false, type: "linear" } as const;
  return (
    <ComposedChart data={data} {...chart(300)}>
      {grid}
      <XAxis {...xAxis(data.length)} />
      <YAxis {...yAxis} {...scale(Math.min(goalKg, ...values) - 0.5, Math.max(goalKg, ...values) + 0.5)} />
      {tooltip<WeightDay>((day) => [
        ...(day.weight !== null ? [`Weigh-in ${num(day.weight, 1)} kg`] : []),
        ...(day.trend !== null ? [`Trend ${num(day.trend, 1)} kg`] : []),
        ...(day.planned !== null ? [`Planned ${num(day.planned, 1)} kg`] : []),
      ])}
      <ReferenceLine y={goalKg} stroke={SOFT} strokeOpacity={0.6} strokeWidth={2} />
      <Line {...line} dataKey="planned" stroke={SOFT} strokeWidth={2} strokeDasharray="5 5" dot={false} />
      <Line {...line} dataKey="weight" stroke="none" dot={{ r: 3, fill: SOFT, fillOpacity: 0.45, stroke: "none" }} />
      <Line
        {...line}
        dataKey="trend"
        stroke={DEFICIT}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        connectNulls
        dot={single ? { r: 5, fill: DEFICIT, stroke: PAGE, strokeWidth: 2 } : false}
      />
    </ComposedChart>
  );
}

