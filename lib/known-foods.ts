import { applySavedFood, foodToMeal, NUTRIENTS, scaleItem, type Meal, type Nutrient } from "./nutrition";
import { foodKey, readQuantity, type FoodIndex, type KnownFood } from "./quick-log";
import { foodSchema, type Food, type Item, type NewFood } from "./schemas";

/**
 * Everything that can be logged without AI. For the same name, the label of a saved food
 * comes first, then the numbers last logged, corrections included, then the foods that were
 * added by a scan or a meal, then the starter list.
 * Needs meals oldest first. Runs after every change to a meal, so it only goes through the
 * person's own foods and takes the starter list as it is.
 */
export function knownFoods(staples: FoodIndex, meals: Pick<Meal, "items">[], saved: Food[]): FoodIndex {
  const known = new Map(staples.foods);
  const words = new Set(staples.words);
  const learned = (key: string, food: KnownFood) => {
    known.set(key, food);
    for (const word of key.split(" ")) words.add(word);
  };

  const labels = saved.filter((food) => !isAutomatic(food));
  for (const food of saved.filter(isAutomatic)) {
    const name = foodKey(food.name, staples.words);
    const said = foodKey(food.said ?? "", staples.words);
    if (name) learned(name, automatic(name, food));
    if (said && !known.has(said)) learned(said, automatic(said, food));
  }

  const savedByName = new Map(labels.map((food) => [food.name, food]));
  for (const [key, items] of loggedItems(meals, staples.words)) {
    learned(key, learn(key, items, known.get(key), savedByName.get(items[0].name)));
  }

  for (const food of labels) {
    const key = foodKey(food.name);
    if (!key) continue;
    const serving = foodToMeal(food, "snack", "").items[0];
    const before = known.get(key);
    learned(key, {
      keys: [key],
      item: serving,
      units: { ...before?.units, ...servingUnits(food) },
      usual: before && "grams" in before.usual ? before.usual : { grams: serving.grams, quantity: serving.quantity },
      note: serving.assumption ? `Uses your saved food. ${serving.assumption}` : "Uses your saved food",
    });
  }
  return { foods: known, words };
}

/** Items by every name they go by, newest first. The person's own words come before the item's name. */
function loggedItems(meals: Pick<Meal, "items">[], words: Set<string>): Map<string, Item[]> {
  const items = meals.toReversed().flatMap((meal) => meal.items).filter((item) => item.grams > 0);
  const byKey = new Map<string, Item[]>();
  const add = (name: string | undefined, item: Item) => {
    const key = name ? foodKey(name, words) : "";
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), item]);
  };
  for (const item of items) add(item.said, item);
  for (const item of items) add(item.name, item);
  return byKey;
}

function learn(key: string, items: Item[], staple: KnownFood | undefined, saved: Food | undefined): KnownFood {
  const [latest] = items;
  // Oldest first, so the latest weight of a katori or a piece wins.
  const learned = items.toReversed().flatMap((item) => {
    const amount = readQuantity(item.quantity);
    return amount && amount.unit !== "g" && amount.unit !== "kg" ? [[amount.unit, item.grams / amount.count]] : [];
  });
  const units: Record<string, number> = { g: 1, ...staple?.units, ...Object.fromEntries(learned), ...(saved && servingUnits(saved)) };
  // The share of bone is only known for plain chicken. For anything else, a weight with bone takes AI.
  if (!staple?.units.g && hasBone(key)) delete units.g;

  return {
    keys: [key],
    item: saved
      ? applySavedFood({ ...latest, saved_food: 1 }, [saved])
      : [...items, ...(staple ? [staple.item] : [])].reduce((best, item) => (item.grams > best.grams && sameFood(best, item) ? item : best)),
    units,
    usual: { grams: latest.grams, quantity: latest.quantity },
    note: saved ? "Uses your saved food" : staple && sameFood(latest, staple.item) ? staple.note : "Same numbers as last time",
  };
}

const hasBone = (key: string) => key.split(" ").includes("bonein");

/** Added without being asked for, so its numbers give way to what the person logs later. */
const isAutomatic = ({ source }: Food) => source === "scan" || source === "meal";

function automatic(key: string, food: Food): KnownFood {
  const serving = foodToMeal(food, "snack", "").items[0];
  const note = food.source === "scan" ? "Uses the packet you scanned" : "Uses the numbers from when you first logged it";
  return {
    keys: [key],
    item: serving,
    units: { ...(!hasBone(key) && { g: 1, ml: 1 }), [servingUnit(food)]: food.serving_grams },
    usual: { grams: serving.grams, quantity: serving.quantity },
    note: serving.assumption ? `${note}. ${serving.assumption}` : note,
  };
}

/**
 * What to add to the saved foods once a meal is saved: every food that is in neither list yet. A food that came
 * from a meal is brought up to date when its numbers were changed. One with an `id` replaces the food that has it.
 * `before` is the meal as it was, so saving an old meal again doesn't bring its old numbers back.
 */
export function foodsToAdd(items: Item[], before: Item[], staples: FoodIndex, saved: Food[]): (NewFood & { id?: string })[] {
  const byKey = new Map(saved.map((food) => [foodKey(food.name, staples.words), food]));
  const found = new Map<string, NewFood & { id?: string }>();
  for (const item of items) {
    const key = foodKey(item.name, staples.words);
    if (!key || item.grams <= 0 || staples.foods.has(key)) continue;
    if (before.some((old) => old.name === item.name && old.grams === item.grams && NUTRIENTS.every((n) => old[n] === item[n]))) continue;
    const have = byKey.get(key);
    if (have && (have.source !== "meal" || sameFood({ ...item, name: have.name }, foodToMeal(have, "snack", "").items[0]))) continue;
    const food = foodSchema.safeParse({ ...itemToFood(item), ...(have && { id: have.id, name: have.name }) });
    if (food.success) found.set(key, { ...food.data, said: food.data.said ?? have?.said ?? null });
  }
  return [...found.values()];
}

/** One katori of it when it was logged in katoris. Otherwise one serving is all that was eaten. */
function itemToFood(item: Item): NewFood {
  const amount = readQuantity(item.quantity);
  const counted = amount && !["g", "kg", "ml"].includes(amount.unit) ? amount : { count: 1, unit: "serving" };
  const round2 = (value: number) => Math.round(value * 100) / 100;
  const each = Object.fromEntries(NUTRIENTS.map((key) => [key, round2(item[key] / counted.count)])) as Record<Nutrient, number>;
  return {
    name: item.name.slice(0, 100),
    serving_name: counted.unit,
    serving_grams: round2(item.grams / counted.count),
    ...each,
    // Estimates can be slightly off here, and the saved foods don't accept that.
    sugar_g: Math.min(each.sugar_g, each.carbs_g),
    saturated_fat_g: Math.min(each.saturated_fat_g, each.fat_g),
    source: "meal",
    barcode: null,
    said: item.said?.slice(0, 100) || null,
  };
}

/** The saved food a scanned packet is already in, by its number or its name. */
export const findScanned = (food: NewFood, saved: Food[]) =>
  saved.find((other) => other.barcode === food.barcode || foodKey(other.name) === foodKey(food.name));

const servingUnit = (food: Food) => readQuantity(`1 ${food.serving_name}`)?.unit ?? "piece";

const servingUnits = (food: Food) => {
  const unit = servingUnit(food);
  return { g: 1, piece: food.serving_grams, serving: food.serving_grams, [unit]: food.serving_grams };
};

/**
 * True when both have the same numbers for the same weight. Logged numbers are rounded, so
 * scaling up from the heavier one stops the rounding from building up each time a food is logged.
 */
function sameFood(a: Item, b: Item): boolean {
  const [light, heavy] = a.grams <= b.grams ? [a, b] : [b, a];
  const scaled = scaleItem(heavy, light.grams);
  return light.name === heavy.name && NUTRIENTS.every((key) => Math.abs(scaled[key] - light[key]) < 0.11);
}
