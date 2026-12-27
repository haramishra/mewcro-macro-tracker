import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { dayGap, deficitByWeekday, fillTanks } from "./deficit";

const plan = { maintenance: 2300, planned: 500, logged: true };
const days = (...deficits: number[]) => deficits.map((deficit, i) => ({ date: addDays("2026-12-07", i), deficit }));
const total = (tanks: ReturnType<typeof fillTanks>) => tanks.flat().reduce((sum, slab) => sum + slab.to - slab.from, 0);

describe("dayGap", () => {
  it("says how much is left to eat today", () => {
    const gap = dayGap({ ...plan, eaten: 1060, isToday: true });
    expect(gap).toMatchObject({
      kind: "deficit",
      figure: 1240,
      label: "kcal deficit so far",
    });
    expect(gap.note).toBe("You can eat 740 more and still keep your planned 500.");
    expect(gap.level).toBeCloseTo(1060 / 2300);
  });

  it("says how far short a day is", () => {
    expect(dayGap({ ...plan, eaten: 2000, isToday: true }).note).toBe("200 short of your planned 500.");
    expect(dayGap({ ...plan, eaten: 1800, isToday: true }).note).toBe("Right on your planned 500.");
  });

  it("compares a finished day with the plan, give or take 50", () => {
    expect(dayGap({ ...plan, eaten: 1500, isToday: false }).note).toBe("300 more than your planned 500.");
    expect(dayGap({ ...plan, eaten: 1840, isToday: false }).note).toBe("Right on your planned 500.");
  });

  it("points out finished days that don't count", () => {
    expect(dayGap({ ...plan, eaten: 1149, isToday: false }).note).toContain("isn't counted");
    expect(dayGap({ ...plan, eaten: 1150, isToday: false }).note).not.toContain("isn't counted");
  });

  it("turns into a surplus above maintenance", () => {
    expect(dayGap({ ...plan, eaten: 2300, isToday: false }).kind).toBe("deficit");
    expect(dayGap({ ...plan, eaten: 2620, isToday: false })).toMatchObject({
      kind: "surplus",
      figure: 320,
      level: 1,
    });
  });

  it("never shows an empty day as a huge deficit", () => {
    expect(dayGap({ ...plan, eaten: 0, logged: false, isToday: true })).toMatchObject({ kind: "planned", figure: 500 });
    expect(dayGap({ ...plan, eaten: 0, logged: false, isToday: false })).toMatchObject({
      kind: "unlogged",
      figure: null,
    });
  });
});

describe("fillTanks", () => {
  it("splits a day that runs over into the next tank", () => {
    const tanks = fillTanks(days(600, 600), 1000);
    expect(tanks.map((tank) => tank.map(({ from, to }) => [from, to]))).toEqual([
      [
        [0, 600],
        [600, 1000],
      ],
      [[0, 200]],
    ]);
  });

  it("takes a surplus from the top", () => {
    const tanks = fillTanks(days(500, 300, -400), 1000);
    expect(tanks).toHaveLength(1);
    expect(tanks[0]).toMatchObject([{ from: 0, to: 400, deficit: 500 }]);
  });

  it("pays back an early surplus first", () => {
    expect(total(fillTanks(days(-400, 300, 500), 1000))).toBe(400);
    expect(fillTanks(days(-400, 300), 1000)).toEqual([]);
  });

  it("always adds up to the total", () => {
    const list = days(620, 410, -900, 380, 700, -250, 1200, 0, 640);
    expect(total(fillTanks(list, 1000))).toBe(list.reduce((sum, day) => sum + day.deficit, 0));
  });
});

describe("deficitByWeekday", () => {
  it("averages each weekday, Monday first, and waits for two of them", () => {
    // 7 December 2026 is a Monday.
    const week = deficitByWeekday(days(500, 400, 0, 0, 0, -300, 100, 700));
    expect(week.map((day) => day.name)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    expect(week[0]).toMatchObject({ count: 2, average: 600 });
    expect(week[5]).toMatchObject({ count: 1, average: null });
  });
});
