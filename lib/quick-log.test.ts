import { describe, expect, it } from "vitest";
import { foodsToAdd, knownFoods } from "./known-foods";
import { caloriesLookOff, scaleItem } from "./nutrition";
import { indexFoods, joinLog, quickLog, readQuantity, splitLog } from "./quick-log";
import { mealInputSchema, type Food, type Item } from "./schemas";
import { staples } from "./staples";

const TODAY = "2026-03-15";
const item = (values: Partial<Item>): Item => ({
  name: "Paneer bhurji", quantity: "1 katori", grams: 120,
  calories: 300, protein_g: 18, carbs_g: 6, fat_g: 22,
  fiber_g: 1, sugar_g: 3, saturated_fat_g: 11, sodium_mg: 400,
  assumption: null, ...values,
});
const whey: Food = {
  id: "x", name: "MuscleBlaze Whey", serving_name: "scoop", serving_grams: 32,
  calories: 125, protein_g: 25, carbs_g: 3, fat_g: 1.5,
  fiber_g: 0, sugar_g: null, saturated_fat_g: null, sodium_mg: 60,
};

const STAPLES = indexFoods(staples());

/** Each entry of `logged` is one meal, oldest first. */
const log = (text: string, logged: Item[][] = [], saved: Food[] = []) =>
  quickLog(text, knownFoods(STAPLES, logged.map((items) => ({ items })), saved), { today: TODAY, mealType: "lunch" });
const read = (...args: Parameters<typeof log>) => log(...args)?.items.map(({ name, grams }) => [name, grams]) ?? null;

describe("everyday meals", () => {
  it("makes a valid meal", () => {
    const meal = log("200g rice, 1 katori daal, 2 eggs")!;
    expect(mealInputSchema.safeParse({ ...meal, eaten_on: "2026-01-01" }).success).toBe(true);
    expect(meal).toMatchObject({ meal_type: "lunch", eaten_on: TODAY, title: "Rice, Dal, Boiled egg" });
    expect(meal.items.map((i) => [i.name, i.quantity, i.grams, i.calories])).toEqual([
      ["Rice", "200 g", 200, 260],
      ["Dal", "1 katori", 150, 108],
      ["Boiled egg", "2 pieces", 100, 155],
    ]);
  });

  it.each([
    ["i ate 200 gms of rice and 2 boiled eggs", [["Rice", 200], ["Boiled egg", 100]]],
    ["200g rice 150g boneless chicken", [["Rice", 200], ["Boneless chicken", 150]]],
    ["rice 200g chicken boneless 150g", [["Rice", 200], ["Boneless chicken", 150]]],
    ["half katori dahi\n1/2 banana", [["Curd", 75], ["Banana", 59]]],
    ["1 1/2 katori chawal", [["Rice", 148.5]]],
    ["one and a half katori dal", [["Dal", 225]]],
    ["two rotis with aloo sabji 100g", [["Roti", 72], ["Potato sabzi", 100]]],
    ["0.5 kg rice.", [["Rice", 500]]],
    ["a glass of milk", [["Milk", 250]]],
    ["patta gobhi 100g", [["Cabbage sabzi", 100]]],
    ["1 tbsp peanut butter", [["Peanut butter", 16]]],
    ["1 sweet bun and 50g chips", [["Sweet bun", 54], ["Potato chips", 50]]],
    ["2 pooris with aloo curry", [["Puri", 72], ["Potato curry", 150]]],
    ["5 kaju, 2 khajoor and 1 tbsp kishmish", [["Cashews", 8], ["Dates", 14.2], ["Raisins", 9]]],
    ["1 vada pav and 1 cup chai", [["Vada pav", 125], ["Chai", 150]]],
    ["tea with milk and sugar, 2 chapatti", [["Chai", 150], ["Roti", 72]]],
    ["6 steamed chiken momos, 100g fried chicken momo", [["Steamed chicken momo", 180], ["Fried chicken momo", 100]]],
    ["100g chiken tikka, 2 parotha, 3 pakoras", [["Chicken tikka", 100], ["Paratha", 112], ["Pakoda", 60]]],
    ["pav with bhaji, 1 glass faluda", [["Pav bhaji", 396], ["Falooda", 250]]],
    ["2 omelettes, 1 slice cheese", [["Omelette", 220], ["Cheese slice", 21]]],
    ["chiken boneless 150g and cabage", [["Boneless chicken", 150], ["Cabbage sabzi", 98]]],
    ["50g raw rice, 100g cauliflower and 100g green peas", [["Rice, raw", 50], ["Boiled cauliflower", 100], ["Green peas", 100]]],
    ["50g dried peas, 60g uncooked chole, 1 katori chole", [["Dried peas", 50], ["Chole, dry", 60], ["Chole", 150]]],
    ["100g raw phool gobhi and 100g aloo gobi", [["Cauliflower, raw", 100], ["Aloo gobi", 100]]],
    ["100g boiled matar, 100g mutter paneer, 100g aloo mutter", [["Green peas", 100], ["Matar paneer", 100], ["Aloo matar", 100]]],
    ["30g dry moong dal, 40g sooji, 2 dried figs", [["Moong dal, dry", 30], ["Suji", 40], ["Dried figs", 16.8]]],
    ["1 sweet potato and 100g raw spinach", [["Boiled sweet potato", 151], ["Spinach, raw", 100]]],
  ])("reads %j", (text, expected) => expect(read(text)).toEqual(expected));

  it("reads the meal and yesterday", () => {
    expect(log("Dinner: 2 eggs")).toMatchObject({ meal_type: "dinner" });
    expect(log("yesterday 2 eggs for breakfast")).toMatchObject({ meal_type: "breakfast", eaten_on: "2026-03-14" });
  });
});

describe("chicken with bone", () => {
  it.each(["200g chicken with bone", "chiken boned 200g", "chicken bone 200g", "200 g bone-in chicken", "chicken curry cut 200g"])("takes the bone out of %j", (text) => {
    const [chicken] = log(text)!.items;
    expect(chicken).toMatchObject({ name: "Chicken with bone", quantity: "200 g", grams: 130, calories: 230.1, protein_g: 35.5 });
    expect(chicken.assumption).toContain("Bone left out");
  });

  it("keeps boneless and raw apart", () => {
    expect(read("200g chicken without bone")).toEqual([["Boneless chicken", 200]]);
    expect(read("200g raw chicken with bone")).toEqual([["Chicken with bone, raw", 130]]);
    expect(read("200g raw boneless chicken")).toEqual([["Boneless chicken, raw", 200]]);
  });

  it("doesn't take the bone out twice when it's logged again", () => {
    const first = log("200g chicken with bone")!.items;
    expect(read("200g chicken with bone", [first])).toEqual([["Chicken with bone", 130]]);
    expect(read("chicken with bone", [first])).toEqual([["Chicken with bone", 130]]);
  });

  it("leaves a weight of any other food with bone to AI", () => {
    const mutton = item({ said: "mutton with bone", name: "Mutton", quantity: "200 g", grams: 140 });
    expect(read("200g mutton with bone", [[mutton]])).toBeNull();
  });
});

describe("what goes to AI", () => {
  it.each([
    "i ate 30g mc nuggets with the provided bbq sauce like 50ml and a small fries",
    "fried rice 200g",
    "200g rice and pizza",
    "200g chicken",
    "rice without oil",
    "1 large banana",
    "rice 200g boneless chicken",
    "butter boneless chicken",
    "rice dal",
    "egg fried rice",
    "2-3 eggs",
    "2 rice",
    "1 bowl dal",
    "50% rice",
    "breakfast 2 eggs, lunch 200g rice",
    "monday 2 eggs",
    "0 eggs",
    "9000g rice",
    "green tea",
    "tea without sugar",
    "chicken tikka masala",
    "50g dried fruit",
    "100g cauliflower rice",
    "100g gobi manchurian",
    "50g rice flour",
    "2 pav with bhaji",
    "2 egg omelette",
    "200g chocolate milk",
    "a glass of coconut milk",
    "constructor",
    "yesterday",
    "200g",
    " , ",
  ])("%j", (text) => expect(log(text)).toBeNull());
});

const split = (text: string) => {
  const found = splitLog(text, STAPLES, TODAY);
  return found && [found.items.map(({ name, grams }) => `${name} ${grams}`), found.rest];
};

describe("splitting off what AI doesn't need", () => {
  it.each([
    ["2 eggs, 200g rice, 1 katori dal, 1 banana and 1 dragonfruit tart", [["Boiled egg 100", "Rice 200", "Dal 150", "Banana 118"], "1 dragonfruit tart"]],
    ["rice, dal, pizza, curd", [["Rice 99", "Dal 150", "Curd 150"], "pizza"]],
    ["Domino's Pizza (2 slices, no cheese)\n2 eggs", [["Boiled egg 100"], "Domino's Pizza (2 slices, no cheese)"]],
    ["2 rotis with dal, curd, pizza", [["Roti 72", "Dal 150", "Curd 150"], "pizza"]],
    ["pizza, one and a half katori dal", [["Dal 225"], "pizza"]],
    ["pizza, tea with milk and sugar", [["Chai 150"], "pizza"]],
    ["Dinner: 2 eggs, pizza", [["Boiled egg 100"], "pizza"]],
  ])("splits %j", (text, expected) => expect(split(text)).toEqual(expected));

  it.each([
    ["1 egg and cheese sandwich, 100g rice", [["Rice 100"], "1 egg and cheese sandwich"]],
    ["mac and cheese, 100g rice", [["Rice 100"], "mac and cheese"]],
    ["salad with cucumber, tomato, 100g rice", [["Rice 100"], "salad with cucumber, tomato"]],
    ["2 eggs, no oil, 100g rice", [["Rice 100"], "2 eggs, no oil"]],
  ])("keeps what belongs together in %j", (text, expected) => expect(split(text)).toEqual(expected));

  it.each([
    "pizza", "2 eggs, 200g rice", "breakfast 2 eggs, lunch 1 pizza", "2 eggs, pizza, 200g", "monday 2 eggs, pizza",
    "2 eggs in the morning, pizza", "2 eggs, pizza, shared with a friend", "2 eggs, pizza, 50g each", "",
  ])("leaves %j whole", (text) => expect(split(text)).toBeNull());

  it("puts the meal back together", () => {
    const text = "yesterday 2 eggs, pizza";
    const pizza = { title: "Pizza", raw_text: "pizza", meal_type: "snack" as const, eaten_on: TODAY, items: [item({ name: "Pizza" })] };
    const now = { today: TODAY, mealType: "lunch" as const };
    const known = splitLog(text, STAPLES, TODAY)!;
    const [meal] = joinLog(known, [pizza], text, now);
    expect(meal).toMatchObject({ title: "Boiled egg, Pizza", raw_text: text, meal_type: "snack", eaten_on: "2026-03-14" });
    expect(meal.items.map(({ name, calories }) => [name, calories])).toEqual([["Boiled egg", 155], ["Pizza", 300]]);
    expect(joinLog(known, [], text, now)).toMatchObject([{ title: "Boiled egg", meal_type: "lunch" }]);
  });
});

describe("learning from logged meals", () => {
  const bhurji = item({ said: "paneer bhurji" });

  it("knows a food after it was logged once", () => {
    expect(log("2 katori paneer bhurji")).toBeNull();
    expect(log("2 katori paneer bhurji", [[bhurji]])!.items[0]).toMatchObject({ grams: 240, calories: 600 });
    expect(log("panner bhurji", [[bhurji]])!.items[0]).toMatchObject({ grams: 120, quantity: "1 katori" });
  });

  it("uses the person's words, even when the food got another name", () => {
    const fries = item({ said: "small fries", name: "French fries, small", quantity: "1 small fries", grams: 80 });
    expect(read("small fries", [[fries]])).toEqual([["French fries, small", 80]]);
    expect(read("2 small fries", [[fries]])).toEqual([["French fries, small", 160]]);
  });

  it("uses the latest numbers and weights over the starter list", () => {
    const mine = item({ said: "dal", name: "Dal", quantity: "1 katori", grams: 180, calories: 200 });
    const corrected = { ...mine, grams: 200, calories: 260 };
    expect(log("1 katori dal", [[mine], [corrected]])!.items[0]).toMatchObject({ grams: 200, calories: 260 });
    expect(log("100g dal", [[mine], [corrected]])!.items[0]).toMatchObject({ calories: 130 });
  });

  it("doesn't change what 200 g means after a weight was corrected", () => {
    const corrected = item({ said: "rice", name: "Rice", quantity: "200 g", grams: 250 });
    expect(read("200g rice", [[corrected]])).toEqual([["Rice", 200]]);
  });

  it("keeps the numbers steady through small amounts", () => {
    const small = log("5g onion")!.items;
    expect(log("100g onion", [small])!.items[0]).toMatchObject({ calories: 40, protein_g: 1.1, sugar_g: 4.2 });
  });

  it("still fixes a typo that was logged once", () => {
    const typo = item({ said: "chiken nuggets", name: "Nuggets", quantity: "6 pieces", grams: 96 });
    expect(read("100g chiken boneless, 3 chicken nuggets", [[typo]])).toEqual([["Boneless chicken", 100], ["Nuggets", 48]]);
  });
});

describe("saved foods", () => {
  it("uses the label by name, and by the person's words once logged", () => {
    expect(read("2 scoops muscleblaze whey", [], [whey])).toEqual([["MuscleBlaze Whey", 64]]);
    const logged = item({ said: "whey", name: whey.name, quantity: "1 scoop", grams: 32, calories: 99, sugar_g: 2 });
    expect(log("2 scoops whey", [[logged]], [whey])!.items[0]).toMatchObject({ grams: 64, calories: 250, sugar_g: 4 });
  });
});

describe("foods added from meals", () => {
  const add = (items: Item[], saved: Food[] = [], before: Item[] = []) => foodsToAdd(items, before, STAPLES, saved);
  const stored = (items: Item[]): Food[] => add(items).map((food, i) => ({ ...food, id: `00000000-0000-4000-8000-00000000000${i}` }));
  const bhurji = item({ said: "bhurji", quantity: "2 katori", grams: 240 });

  it("adds only new ones, per unit", () => {
    const rice = item({ name: "Rice" });
    expect(add([rice, item({ name: whey.name }), bhurji, bhurji], [whey])).toMatchObject([
      { name: "Paneer bhurji", serving_name: "katori", serving_grams: 120, calories: 150, source: "meal", said: "bhurji" },
    ]);
    expect(add([item({ quantity: "120 g" })])).toMatchObject([{ serving_name: "serving", serving_grams: 120, calories: 300 }]);
    expect(add([item({ grams: 0 })])).toEqual([]);
    expect(add([item({ sugar_g: 9 })])).toMatchObject([{ sugar_g: 6 }]);
  });

  it("knows them without the meal, by either name", () => {
    expect(log("1 katori paneer bhurji", [], stored([bhurji]))!.items[0]).toMatchObject({ grams: 120, calories: 150 });
    expect(log("60g bhurji", [], stored([bhurji]))!.items[0]).toMatchObject({ name: "Paneer bhurji", calories: 75 });
  });

  it("lets later corrections win, and keeps them", () => {
    const saved = stored([bhurji]);
    const corrected = { ...bhurji, calories: 500 };
    expect(log("2 katori bhurji", [[corrected]], saved)!.items[0].calories).toBe(500);
    expect(add([corrected], saved)).toMatchObject([{ id: saved[0].id, calories: 250 }]);
    expect(add([bhurji], saved)).toEqual([]);
    expect(add([corrected], saved, [corrected])).toEqual([]);
    expect(add([corrected], [{ ...saved[0], source: "label" }])).toEqual([]);
  });

  it("doesn't change a starter food, or read a weight with bone", () => {
    expect(read("1 banana", [], stored([item({ name: "Banana, large", said: "banana", grams: 136 })]))).toEqual([["Banana", 118]]);
    const mutton = stored([item({ said: "mutton with bone", name: "Mutton", quantity: "200 g", grams: 140 })]);
    expect(read("200g mutton with bone", [], mutton)).toBeNull();
  });
});

describe("starter foods", () => {
  it("have numbers that add up, and a serving that works", () => {
    for (const { item: food, keys } of staples()) {
      expect(caloriesLookOff(food), food.name).toBe(false);
      expect(food.sugar_g, food.name).toBeLessThanOrEqual(food.carbs_g);
      expect(food.saturated_fat_g, food.name).toBeLessThanOrEqual(food.fat_g);
      for (const key of keys) expect(read(key)?.[0][0], key).toBe(food.name);
    }
  });
  it("have no name twice", () => {
    const keys = staples().flatMap((food) => food.keys);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });
  it("scale", () => expect(scaleItem(staples()[0].item, 50).calories).toBe(65));
});

it("reads the amount of a logged item", () => {
  expect(readQuantity("2 eggs")).toEqual({ count: 2, unit: "piece" });
  expect(readQuantity("Half plate")).toEqual({ count: 0.5, unit: "plate" });
  expect(readQuantity("1 bowl (200 g)")).toBeNull();
  expect(readQuantity("some")).toBeNull();
});
