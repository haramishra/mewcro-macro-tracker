import { describe, expect, it } from "vitest";
import { asMeal, changeDay, changeMeals, newMealId } from "./optimistic";
import { mealInputSchema, type MealInput } from "./schemas";

const DAY = "2026-03-15";
const input = (calories: number, eaten_on = DAY): MealInput => ({
  raw_text: "roti",
  title: "Roti",
  meal_type: "lunch",
  eaten_on,
  items: [
    { name: "Roti", quantity: "1 roti", grams: 40, calories, protein_g: 0.1, carbs_g: 20, fat_g: 1, fiber_g: 3, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 100, assumption: null },
  ],
});
const a = asMeal(input(100), "a");
const b = asMeal(input(200), "b");

describe("newMealId", () => {
  it("makes ids the server accepts, a different one each time", () => {
    const ids = Array.from({ length: 200 }, newMealId);
    for (const id of ids) expect(mealInputSchema.safeParse({ ...input(1), id }).success).toBe(true);
    expect(new Set(ids).size).toBe(200);
  });
});

describe("changeMeals", () => {
  it("adds, edits in place and deletes", () => {
    const edited = asMeal(input(150), "a");
    expect(changeMeals([a], [{ after: b }], DAY)).toEqual([a, b]);
    expect(changeMeals([a, b], [{ before: a, after: edited }], DAY)).toEqual([edited, b]);
    expect(changeMeals([a, b], [{ before: a }], DAY)).toEqual([b]);
  });
  it("leaves out meals for another day, and meals moved to one", () => {
    expect(changeMeals([a], [{ after: asMeal(input(1, "2026-03-14"), "c") }], DAY)).toEqual([a]);
    expect(changeMeals([a, b], [{ before: a, after: asMeal(input(100, "2026-03-14"), "a") }], DAY)).toEqual([b]);
  });
  it("doesn't add a meal twice", () => {
    expect(changeMeals([a, b], [{ after: b }], DAY)).toEqual([a, b]);
  });
});

describe("changeDay", () => {
  const keys = ["calories", "protein_g"] as const;
  it("adds to a day, logged or not", () => {
    expect(changeDay(undefined, [{ after: a }], DAY, keys)).toEqual({ calories: 100, protein_g: 0.1 });
    expect(changeDay({ calories: 100, protein_g: 1 }, [{ after: b }], DAY, keys)!.calories).toBe(300);
  });
  it("moves a meal between days", () => {
    const moved = { before: a, after: asMeal(input(100, "2026-03-14"), "a") };
    expect(changeDay({ calories: 300, protein_g: 1 }, [moved], DAY, keys)!.calories).toBe(200);
    expect(changeDay(undefined, [moved], "2026-03-14", keys)!.calories).toBe(100);
  });
  it("is unlogged again once the last meal is gone, despite rounding", () => {
    expect(changeDay({ calories: 100, protein_g: 0.1 + 0.2 - 0.2 }, [{ before: a }], DAY, keys)).toBeUndefined();
  });
  it("leaves other days alone", () => {
    const day = { calories: 5, protein_g: 5 };
    expect(changeDay(day, [{ after: a }], "2026-03-14", keys)).toBe(day);
  });
});
