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
import { macroCalories, wellOver, type Totals } from "@/lib/nutrition";

const INK = "var(--foreground)";
const SOFT = "var(--muted-foreground)";
const FAINT = "var(--border)";
const LABEL = "var(--popover)";
const MAIN = "var(--primary)";
const BAR = "var(--bar)";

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

/** A softly rounded bar. Today isn't finished, so it gets a lighter fill. */
function DayBar({ x, y, width, height, fill, payload }: BarShapeProps) {
  const top = Math.min(Number(y), Number(y) + Number(height));
  const w = Math.max(0, Number(width));
  const h = Math.abs(Number(height));
  return (
    <rect
      x={Number(x)}
      y={top}
      width={w}
      height={h}
      rx={Math.min(5, w / 3, h / 2)}
      fill={fill}
      fillOpacity={(payload as ChartDay).isToday ? 0.35 : 1}
    />
  );
}

/** The same bar with a sliver of white between stacked parts. */
const StackedBar = (props: BarShapeProps) => <DayBar {...props} height={Math.max(0, Number(props.height) - 1.5)} />;

/** A white casing keeps the line visible where it crosses bars. */
const levelLine = (y: number) => [
  <ReferenceLine key="casing" y={y} stroke={LABEL} strokeWidth={3} zIndex={500} />,
  <ReferenceLine key="line" y={y} stroke={INK} strokeWidth={1.25} zIndex={501} />,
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
      <figcaption className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className="title">{title}</span>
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

const COLORS = { calories: BAR, protein_g: "var(--protein)", fiber_g: "var(--fiber)" };

export function DailyBars({
  data,
  nutrient,
  name,
  unit,
  target,
  height = 220,
}: {
  data: ChartDay[];
  nutrient: keyof typeof COLORS;
  name: string;
  unit: string;
  target: number;
  height?: number;
}) {
  return (
    <BarChart data={data} barCategoryGap="18%" {...chart(height)}>
      {grid}
      <XAxis {...xAxis(data.length)} />
      <YAxis {...yAxis} {...scale(0, Math.max(target, ...data.map((day) => day[nutrient] ?? 0)))} />
      {tooltip<ChartDay>((day) =>
        day[nutrient] === undefined
          ? ["Nothing logged"]
          : [`${name} ${num(day[nutrient])} ${unit}`, `Target ${num(target)} ${unit}`]
      )}
      <Bar
        dataKey={nutrient}
        fill={COLORS[nutrient]}
        shape={(props: BarShapeProps) => {
          const over = nutrient === "calories" && wellOver((props.payload as ChartDay).calories ?? 0, target);
          return <DayBar {...props} fill={over ? MAIN : COLORS[nutrient]} />;
        }}
        isAnimationActive={false}
      />
      {levelLine(target)}
    </BarChart>
  );
}

export function MacroBars({ data }: { data: ChartDay[] }) {
  const calories = data.map((day) => (day.protein_g === undefined ? null : macroCalories(day as Totals)));
  const days = data.map((day, i) => ({ ...day, ...calories[i] }));
  const totals = calories.map((c) => (c ? c.protein + c.carbs + c.fat : 0));
  const bar = { stackId: "macros", shape: StackedBar, isAnimationActive: false };
  return (
    <BarChart data={days} barCategoryGap="18%" {...chart(220)}>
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
    <BarChart data={data} barCategoryGap="18%" {...chart(220)}>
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
        fill={BAR}
        shape={(props: BarShapeProps) => (
          <DayBar {...props} fill={((props.payload as DeficitDay).deficit ?? 0) < 0 ? MAIN : BAR} />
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
    <ComposedChart data={data} {...chart(240)}>
      {grid}
      <XAxis {...xAxis(data.length)} axisLine={false} />
      <YAxis {...yAxis} {...scale(min - room, max + room, 0.1)} tickFormatter={(value: number) => signed(value, 1)} />
      {tooltip<ChangeDay>((day) => [`Estimated ${signed(day.kg, 1)} kg`])}
      <ReferenceLine y={0} stroke={SOFT} />
      <Line
        dataKey="kg"
        type="linear"
        stroke={INK}
        strokeWidth={2.5}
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
        stroke={MAIN}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        connectNulls
        dot={single ? { r: 5, fill: MAIN, stroke: LABEL, strokeWidth: 2 } : false}
      />
    </ComposedChart>
  );
}

