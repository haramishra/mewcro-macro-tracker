import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { dayGap, deficitByWeekday, fillTanks } from "./deficit";

const plan = { maintenance: 2300, planned: 500, logged: true };
const days = (...deficits: number[]) => deficits.map((deficit, i) => ({ date: addDays("2026-12-07", i), deficit }));
const total = (tanks: ReturnType<typeof fillTanks>) => tanks.flat().reduce((sum, slab) => sum + slab.to - slab.from, 0);

describe("dayGap", () => {
  const today = (eaten: number, planned = 500) => dayGap({ ...plan, planned, eaten, isToday: true });

  it("says how much of today's target is left", () => {
    const gap = today(1060);
    expect(gap).toMatchObject({
      kind: "left",
      figure: 740,
      label: "kcal left today",
      note: "Your target is 1,800 kcal, for a deficit of 500.",
    });
    expect(gap.level).toBeCloseTo(1060 / 2300);
  });

  it("has nothing left exactly on the target, and is over 1 kcal later", () => {
    expect(today(1800)).toMatchObject({ kind: "left", figure: 0, note: "You've reached your 1,800 kcal target." });
    expect(today(1800.4)).toMatchObject({ kind: "left", figure: 0 });
    expect(today(1801)).toMatchObject({ kind: "over", figure: 1, label: "kcal over target" });
  });

  it("says that a day over the target can still be a deficit", () => {
    expect(today(1920)).toMatchObject({
      kind: "over",
      figure: 120,
      note: "Still a deficit of 380, but short of your planned 500.",
    });
  });

  it("is a surplus only above maintenance, and keeps counting from the target", () => {
    expect(today(2300)).toMatchObject({
      kind: "over",
      figure: 500,
      note: "That's all of your maintenance, so there is no deficit left.",
      level: 1,
    });
    expect(today(2301)).toMatchObject({
      kind: "surplus",
      figure: 501,
      label: "kcal over target",
      note: "1 of it is over maintenance, so today is a surplus.",
      level: 1,
    });
  });

  it("goes straight to a surplus when no deficit is planned", () => {
    expect(today(2000, 0)).toMatchObject({ kind: "left", figure: 300, note: "Your target is 2,300 kcal." });
    expect(today(2300, 0)).toMatchObject({ kind: "left", figure: 0, level: 1 });
    expect(today(2320, 0)).toMatchObject({
      kind: "surplus",
      figure: 20,
      note: "All of it is over maintenance, so today is a surplus.",
    });
  });

  it("compares a finished day with the plan, give or take 50", () => {
    expect(dayGap({ ...plan, eaten: 1500, isToday: false }).note).toBe("300 more than your planned 500.");
    expect(dayGap({ ...plan, eaten: 1840, isToday: false }).note).toBe("Right on your planned 500.");
  });

  it("points out finished days that don't count", () => {
    expect(dayGap({ ...plan, eaten: 1149, isToday: false }).note).toContain("isn't counted");
    expect(dayGap({ ...plan, eaten: 1150, isToday: false }).note).not.toContain("isn't counted");
  });

  it("turns a finished day into a surplus above maintenance", () => {
    expect(dayGap({ ...plan, eaten: 2300, isToday: false }).kind).toBe("deficit");
    expect(dayGap({ ...plan, eaten: 2620, isToday: false })).toMatchObject({
      kind: "surplus",
      figure: 320,
      label: "kcal over maintenance",
      level: 1,
    });
  });

  it("starts today with the whole target, and shows no figure for an empty past day", () => {
    const empty = { ...plan, eaten: 0, logged: false, isToday: true };
    expect(dayGap(empty)).toMatchObject({
      kind: "left",
      figure: 1800,
      note: "That's your whole target, for a deficit of 500.",
      level: 0,
    });
    expect(dayGap({ ...empty, planned: 0 })).toMatchObject({ figure: 2300, note: "That's your whole target." });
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
