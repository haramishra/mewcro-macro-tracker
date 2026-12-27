import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import {
  applySavedFood,
  averageByMealType,
  averageDays,
  caloriesLookOff,
  caloriesMet,
  foodToMeal,
  groupByDay,
  mealAgain,
  recentMeals,
  scaleItem,
  sumTotals,
  weeklyReport,
  withItems,
  type Meal,
} from "./nutrition";
import { mealInputSchema, type Food, type Item, type Profile } from "./schemas";

const TODAY = "2026-03-15";

const item = (values: Partial<Item> = {}): Item => ({
  name: "Roti",
  quantity: "2 rotis",
  grams: 80,
  calories: 240,
  protein_g: 8,
  carbs_g: 46,
  fat_g: 3,
  fiber_g: 6,
  sugar_g: 1,
  saturated_fat_g: 0.5,
  sodium_mg: 300,
  assumption: null,
  ...values,
});

const meal = (eaten_on: string, items: Item[], meal_type: Meal["meal_type"] = "lunch"): Meal => ({
  id: "x",
  raw_text: "x",
  title: "x",
  eaten_on,
  meal_type,
  items,
  ...sumTotals(items),
});

const profile = {
  maintenance_calories: 2400,
  deficit_calories: 400,
  protein_g: 120,
  fiber_g: 28,
} as Profile;

describe("item totals", () => {
  it("sums every nutrient without floating point noise", () => {
    const totals = sumTotals([item({ protein_g: 0.1 }), item({ protein_g: 0.2 })]);
    expect(totals).toMatchObject({ calories: 480, protein_g: 0.3, sodium_mg: 600 });
  });

  it("is zero for no items", () => {
    expect(sumTotals([]).calories).toBe(0);
  });
});

const whey: Food = {
  id: "x", name: "My whey", serving_name: "scoop", serving_grams: 32,
  calories: 125, protein_g: 25, carbs_g: 3, fat_g: 1.5,
  fiber_g: 0, sugar_g: null, saturated_fat_g: null, sodium_mg: 60,
};

describe("saved foods", () => {
  it("takes the numbers from the label, scaled to the amount eaten", () => {
    const eaten = applySavedFood({ ...item({ name: "Whey", grams: 48 }), saved_food: 1 }, [whey]);
    expect(eaten).toMatchObject({ name: "My whey", grams: 48, calories: 187.5, protein_g: 37.5, fiber_g: 0, sodium_mg: 90 });
    expect(eaten).not.toHaveProperty("saved_food");
  });

  it("keeps the estimate where the label says nothing", () => {
    const eaten = applySavedFood({ ...item({ grams: 32, sugar_g: 2 }), saved_food: 1 }, [whey]);
    expect(eaten.sugar_g).toBe(2);
  });

  it("leaves other items alone, including a number that isn't on the list", () => {
    expect(applySavedFood({ ...item(), saved_food: null }, [whey])).toEqual(item());
    expect(applySavedFood({ ...item(), saved_food: 7 }, [whey])).toEqual(item());
    expect(applySavedFood({ ...item(), saved_food: 0 }, [whey])).toEqual(item());
  });
});

describe("logging a saved food", () => {
  const assumption = (values: Partial<Food>) => foodToMeal({ ...whey, ...values }, "snack", TODAY).items[0].assumption;

  it("makes a valid meal of one serving, with the numbers from the label", () => {
    const logged = foodToMeal(whey, "breakfast", TODAY);
    expect(logged).toEqual({
      title: "My whey",
      raw_text: "My whey",
      meal_type: "breakfast",
      eaten_on: TODAY,
      items: [
        {
          name: "My whey", quantity: "1 scoop", grams: 32,
          calories: 125, protein_g: 25, carbs_g: 3, fat_g: 1.5,
          fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 60,
          assumption: "The label doesn't give sugar or saturated fat",
        },
      ],
    });
    expect(mealInputSchema.safeParse(logged).success).toBe(true);
  });

  it("names only what the label leaves out, and a 0 isn't left out", () => {
    expect(assumption({ sugar_g: 0, saturated_fat_g: 0 })).toBeNull();
    expect(assumption({ sugar_g: 0, saturated_fat_g: 0, sodium_mg: null })).toBe("The label doesn't give sodium");
    expect(assumption({ fiber_g: null, sodium_mg: null })).toBe(
      "The label doesn't give fiber, sugar, saturated fat or sodium"
    );
  });
});

describe("logging a meal again", () => {
  const titled = (title: string, eaten_on: string, items = [item()]): Meal => ({ ...meal(eaten_on, items), title });
  const titles = (meals: Meal[], limit?: number) => recentMeals(meals, limit).map((m) => m.title);

  it("is a new meal, without the id or totals of the original", () => {
    const original = titled("Lunch", "2026-03-10");
    expect(mealAgain(original, TODAY)).toEqual({
      title: "Lunch", raw_text: "x", meal_type: "lunch", items: original.items, eaten_on: TODAY,
    });
  });

  it("lists the newest first and keeps the latest of the same meal", () => {
    const recent = recentMeals([
      titled("Dal", "2026-03-10", [item({ calories: 100 })]),
      titled("Oats", "2026-03-11"),
      titled(" dal ", "2026-03-12", [item({ name: "roti ", calories: 200 })]),
    ]);
    expect(recent.map((m) => [m.title, m.calories])).toEqual([[" dal ", 200], ["Oats", 240]]);
    expect(recent[0]).not.toHaveProperty("id");
  });

  it("keeps meals with the same title but different items", () => {
    const other = [item(), item({ name: "Curd" })];
    expect(titles([titled("Lunch", "2026-03-10"), titled("Lunch", "2026-03-11", other)])).toHaveLength(2);
  });

  it("stops at the limit, counting repeats once", () => {
    const meals = ["A", "B", "C", "D", "E", "F", "G", "G"].map((title) => titled(title, "2026-03-10"));
    expect(titles(meals)).toEqual(["G", "F", "E", "D", "C", "B"]);
    expect(titles(meals, 2)).toEqual(["G", "F"]);
    expect(titles([])).toEqual([]);
  });
});

describe("adding to a logged meal", () => {
  const logged = { id: "x", title: "Dal, rice", raw_text: "dal rice", meal_type: "lunch" as const, eaten_on: TODAY, items: [item()] };
  const banana = item({ name: "Banana" });
  const milk = item({ name: "Milk" });

  it("adds the food to the title and the person's words, and stays the same meal", () => {
    const rows = [{ item: item() }, { item: banana, added: "banana and milk" }, { item: milk, added: "banana and milk" }];
    expect(withItems(logged, rows)).toEqual({
      ...logged, title: "Dal, rice, Banana, Milk", raw_text: "dal rice, banana and milk", items: [item(), banana, milk],
    });
  });

  it("leaves the title and words alone when nothing was added", () => {
    expect(withItems(logged, [{ item: milk }])).toEqual({ ...logged, items: [milk] });
  });

  it("drops the old title when none of the original food is left", () => {
    expect(withItems(logged, [{ item: banana, added: "banana" }]).title).toBe("Banana");
  });

  it("stays within what can be saved", () => {
    const long = { ...logged, id: undefined, eaten_on: "2026-01-01", title: "a".repeat(200), raw_text: "b".repeat(1000) };
    expect(mealInputSchema.safeParse(withItems(long, [{ item: item() }, { item: banana, added: "banana" }])).success).toBe(true);
  });
});

describe("grams scaling", () => {
  it("scales all nutrition in proportion", () => {
    expect(scaleItem(item(), 120)).toMatchObject({
      grams: 120, calories: 360, protein_g: 12, carbs_g: 69, fat_g: 4.5, fiber_g: 9, sugar_g: 1.5, saturated_fat_g: 0.8, sodium_mg: 450,
    });
    expect(scaleItem(item(), 0).calories).toBe(0);
  });

  it("only changes the weight when the original weight is zero", () => {
    expect(scaleItem(item({ grams: 0 }), 50)).toMatchObject({ grams: 50, calories: 240 });
  });
});

describe("calorie check", () => {
  it("flags items more than 20% off", () => {
    expect(caloriesLookOff(item())).toBe(false); // expected 243
    expect(caloriesLookOff(item({ calories: 291 }))).toBe(false);
    expect(caloriesLookOff(item({ calories: 300 }))).toBe(true);
    expect(caloriesLookOff(item({ calories: 150 }))).toBe(true);
  });

  it("ignores gaps under 5 kcal", () => {
    expect(caloriesLookOff(item({ calories: 2, protein_g: 0.2, carbs_g: 0, fat_g: 0 }))).toBe(false);
  });
});

describe("daily grouping and averages", () => {
  const meals = [
    meal("2026-03-10", [item({ calories: 1000 })]),
    meal("2026-03-10", [item({ calories: 1000 })], "dinner"),
    meal("2026-03-12", [item({ calories: 1000 })]),
  ];

  it("adds meals on the same date and leaves empty dates out", () => {
    const byDay = groupByDay(meals);
    expect([...byDay.keys()]).toEqual(["2026-03-10", "2026-03-12"]);
    expect(byDay.get("2026-03-10")!.calories).toBe(2000);
  });

  it("averages logged days only", () => {
    const { days, average } = averageDays(groupByDay(meals), ["2026-03-10", "2026-03-11", "2026-03-12"]);
    expect(days).toBe(2);
    expect(average!.calories).toBe(1500);
  });

  it("has no average with nothing logged", () => {
    expect(averageDays(new Map(), ["2026-03-10"])).toEqual({ days: 0, average: null });
  });

  it("splits the daily average by meal type", () => {
    expect(averageByMealType(meals)).toEqual([
      { type: "breakfast", calories: 0 },
      { type: "lunch", calories: 1000 },
      { type: "dinner", calories: 500 },
      { type: "snack", calories: 0 },
    ]);
  });
});

describe("calorie target", () => {
  it("counts within 10% either way", () => {
    expect([1799, 1800, 2200, 2201].map((n) => caloriesMet(n, 2000))).toEqual([false, true, true, false]);
  });
});

describe("weekly report", () => {
  const day = (ago: number, values: Partial<Item>) => meal(addDays(TODAY, -ago), [item(values)]);
  const weighIns = [
    { id: "a", weighed_on: addDays(TODAY, -8), weight_kg: 80 },
    { id: "b", weighed_on: addDays(TODAY, -1), weight_kg: 79 },
  ];
  const meals = [
    day(0, { calories: 9000 }), // today never counts
    day(1, { name: "Dal", calories: 2000, protein_g: 130, fiber_g: 30 }),
    day(2, { name: "dal ", calories: 2100, protein_g: 110, fiber_g: 20 }),
    day(7, { name: "Pizza", calories: 2500, protein_g: 90, fiber_g: 10 }),
    day(8, { calories: 2400 }),
    day(9, { calories: 2400 }),
    day(14, { calories: 2400 }),
    day(15, { calories: 9000 }), // before both weeks
  ];
  const report = weeklyReport({ meals, weighIns, profile, today: TODAY });

  it("compares the last 7 complete days with the 7 before", () => {
    expect(report).toMatchObject({ daysLogged: 3, daysBefore: 3, comparable: true });
    expect(report.averages[0]).toMatchObject({ key: "calories", current: 2200, previous: 2400, change: -200 });
    expect(report.averages[0].percent).toBeCloseTo(-8.33, 1);
    expect(report.trendChange).toBe(-1);
    expect(report.averageDeficit).toBe(200);
  });

  it("counts days each target was met", () => {
    expect(report.met).toEqual({ calories: 2, protein: 1, fiber: 1 });
  });

  it("finds the extreme days and top foods, merging the same food", () => {
    expect(report.highest!.calories).toBe(2500);
    expect(report.lowest!.calories).toBe(2000);
    expect(report.topCalories).toEqual([{ name: "Dal", amount: 4100 }, { name: "Pizza", amount: 2500 }]);
  });

  it("makes no comparison with too few days", () => {
    const thin = weeklyReport({ meals: meals.slice(0, 5), weighIns: [], profile, today: TODAY });
    expect(thin.comparable).toBe(false);
    expect(thin.averages[0]).toMatchObject({ change: null, percent: null });
    expect(thin.trendChange).toBeNull();
  });
});
