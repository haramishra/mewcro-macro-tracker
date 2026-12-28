import { applySavedFood, foodToMeal, NUTRIENTS, scaleItem, type Meal } from "./nutrition";
import { foodKey, readQuantity, type FoodIndex, type KnownFood } from "./quick-log";
import type { Food, Item } from "./schemas";

/**
 * Everything that can be logged without AI. For the same name, the label of a saved food
 * comes first, then the numbers last logged, corrections included, then the starter list.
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

  const savedByName = new Map(saved.map((food) => [food.name, food]));
  for (const [key, items] of loggedItems(meals, staples.words)) {
    learned(key, learn(key, items, known.get(key), savedByName.get(items[0].name)));
  }

  for (const food of saved) {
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
  if (!staple && key.split(" ").includes("bonein")) delete units.g;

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

const servingUnits = (food: Food) => {
  const unit = readQuantity(`1 ${food.serving_name}`)?.unit ?? "piece";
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
