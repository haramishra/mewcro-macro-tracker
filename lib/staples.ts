import type { Item } from "./schemas";
import type { KnownFood } from "./quick-log";

/**
 * Everyday foods that can be logged without AI, before the person has logged them once.
 * After that their own numbers win. See known-foods.ts.
 *
 * Numbers are per 100 g as eaten: calories, protein, carbs with fiber, fat, fiber, sugar,
 * saturated fat, sodium in mg.
 * Sources: USDA FoodData Central (SR Legacy), and the Indian Nutrient Databank (INDB) for
 * cooked dishes. INDB leaves fiber out of carbs, so it is added here. Its numbers include
 * the oil in the recipe.
 */
type Per100 = [number, number, number, number, number, number, number, number];
type Staple = {
  name: string;
  /** What people call it. The order of the words doesn't matter. */
  aliases: string[];
  per100: Per100;
  /** Grams in one of each unit, besides grams. */
  units: Record<string, number>;
  /** Counted when no amount is given and it was never logged before. */
  serving: [count: number, unit: string];
  note?: string;
};

/** Edible share of a chicken curry cut. Indian broiler trials find 1.7 to 2 parts meat to 1 part bone. */
export const CHICKEN_MEAT_SHARE = 0.65;

/** Household measures for something that weighs `density` grams per ml. A katori is 150 ml. */
const volume = (density: number) => ({
  katori: Math.round(150 * density),
  cup: Math.round(240 * density),
  tbsp: Math.round(15 * density),
  tsp: Math.round(5 * density),
});
const liquid = { ...volume(1), ml: 1, glass: 250 };
const RICE = volume(0.66);
const SABZI = volume(0.65);
const GRAVY = volume(1);

const BONE = "Bone left out, 35% of the weight";

const STAPLES: Staple[] = [
  { name: "Rice", aliases: ["rice", "white rice", "boiled rice", "steamed rice"], per100: [130, 2.7, 28.2, 0.3, 0.4, 0.1, 0.1, 1], units: RICE, serving: [1, "katori"] },
  { name: "Brown rice", aliases: ["brown rice"], per100: [123, 2.7, 25.6, 1, 1.6, 0.2, 0.3, 4], units: RICE, serving: [1, "katori"] },
  { name: "Roti", aliases: ["roti"], per100: [202, 5.9, 41.9, 3.6, 6.3, 1, 1.7, 1], units: { piece: 36 }, serving: [1, "piece"] },
  { name: "Paratha", aliases: ["paratha", "parantha"], per100: [298, 5.1, 36.1, 16.9, 5.4, 0.9, 2, 62], units: { piece: 56 }, serving: [1, "piece"] },
  { name: "White bread", aliases: ["bread", "white bread"], per100: [267, 8.2, 49.6, 3.6, 2.3, 4.3, 0.8, 298], units: { piece: 25, slice: 25 }, serving: [1, "slice"] },
  { name: "Brown bread", aliases: ["brown bread", "wheat bread", "whole wheat bread"], per100: [252, 12.5, 42.7, 3.5, 6, 4.3, 0.7, 455], units: { piece: 32, slice: 32 }, serving: [1, "slice"] },

  // The average of seven everyday dals in INDB.
  { name: "Dal", aliases: ["dal", "dal tadka", "dal fry"], per100: [72, 3.1, 9.5, 3.3, 2.3, 0.5, 1.1, 124], units: GRAVY, serving: [1, "katori"] },
  { name: "Sambar", aliases: ["sambar", "sambhar"], per100: [97, 3.4, 14.1, 4.4, 3.5, 3.3, 1.9, 160], units: GRAVY, serving: [1, "katori"] },
  // INDB has no plain cabbage sabzi. This is the one with peas.
  { name: "Cabbage sabzi", aliases: ["cabbage", "cabbage sabzi", "cabbage curry"], per100: [64, 3.2, 10.2, 2.6, 4, 1, 0.3, 254], units: SABZI, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Boiled cabbage", aliases: ["boiled cabbage", "steamed cabbage"], per100: [23, 1.3, 5.5, 0.1, 1.9, 2.8, 0, 8], units: SABZI, serving: [1, "katori"] },
  { name: "Potato sabzi", aliases: ["potato", "potato sabzi", "dry potato"], per100: [103, 1.6, 16.3, 4.2, 1.9, 0.3, 0.5, 200], units: SABZI, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Potato curry", aliases: ["potato curry"], per100: [90, 1.5, 12.8, 4.5, 2.4, 1.6, 0.5, 78], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Boiled potato", aliases: ["boiled potato", "steamed potato"], per100: [86, 1.7, 20, 0.1, 1.8, 0.9, 0, 5], units: { ...SABZI, piece: 125 }, serving: [1, "piece"] },
  { name: "Aloo gobi", aliases: ["potato gobi", "potato gobhi", "potato cauliflower"], per100: [106, 1.9, 9, 8.1, 3, 0.4, 1, 255], units: SABZI, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Aloo matar", aliases: ["potato matar", "potato mutter"], per100: [101, 3.5, 13.3, 5.1, 3.6, 1.9, 0.6, 155], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Bhindi sabzi", aliases: ["bhindi", "bhindi sabzi", "bhindi fry"], per100: [111, 1.8, 8.1, 9.3, 3.6, 1.4, 1.2, 93], units: SABZI, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Palak paneer", aliases: ["palak paneer"], per100: [78, 4, 6.3, 4.8, 1.9, 2.6, 1.6, 167], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Matar paneer", aliases: ["matar paneer", "mutter paneer"], per100: [135, 6.6, 12.6, 7.8, 3.3, 3.9, 2.2, 157], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },

  { name: "Boneless chicken", aliases: ["boneless chicken", "boneless chicken boiled"], per100: [177, 27.3, 0, 6.7, 0, 0, 1.8, 70], units: {}, serving: [100, "g"], note: "Cooked weight, no oil or gravy counted" },
  { name: "Boneless chicken, raw", aliases: ["raw boneless chicken"], per100: [119, 21.4, 0, 3.1, 0, 0, 0.8, 77], units: {}, serving: [100, "g"], note: "Raw weight, no oil or gravy counted" },
  { name: "Chicken with bone", aliases: ["bonein chicken"], per100: [177, 27.3, 0, 6.7, 0, 0, 1.8, 70], units: { g: CHICKEN_MEAT_SHARE }, serving: [150, "g"], note: `${BONE}. Cooked weight, no oil or gravy counted` },
  { name: "Chicken with bone, raw", aliases: ["raw bonein chicken"], per100: [119, 21.4, 0, 3.1, 0, 0, 0.8, 77], units: { g: CHICKEN_MEAT_SHARE }, serving: [150, "g"], note: `${BONE}. Raw weight, no oil or gravy counted` },
  { name: "Chicken breast", aliases: ["chicken breast", "boneless chicken breast"], per100: [165, 31, 0, 3.6, 0, 0, 1, 74], units: {}, serving: [100, "g"], note: "Cooked weight, no oil counted" },
  { name: "Chicken breast, raw", aliases: ["raw chicken breast", "raw boneless chicken breast"], per100: [120, 22.5, 0, 2.6, 0, 0, 0.6, 45], units: {}, serving: [100, "g"], note: "Raw weight, no oil counted" },
  { name: "Chicken curry", aliases: ["chicken curry"], per100: [129, 11.8, 4.8, 7.6, 1.4, 1.8, 0.8, 108], units: GRAVY, serving: [1, "katori"], note: "Meat and gravy, no bone" },

  { name: "Boiled egg", aliases: ["egg", "boiled egg", "hard boiled egg", "whole egg"], per100: [155, 12.6, 1.1, 10.6, 0, 1.1, 3.3, 124], units: { piece: 50 }, serving: [1, "piece"] },
  { name: "Fried egg", aliases: ["fried egg", "egg fry"], per100: [196, 13.6, 0.8, 14.8, 0, 0.4, 4.3, 207], units: { piece: 46 }, serving: [1, "piece"] },
  { name: "Egg white", aliases: ["egg white", "boiled egg white"], per100: [52, 10.9, 0.7, 0.2, 0, 0.7, 0, 166], units: { piece: 33 }, serving: [1, "piece"] },
  { name: "Egg curry", aliases: ["egg curry"], per100: [118, 5.4, 6.1, 8.8, 2.1, 1.9, 1.7, 142], units: GRAVY, serving: [1, "katori"], note: "Egg and gravy" },

  { name: "Milk", aliases: ["milk", "whole milk"], per100: [61, 3.2, 4.8, 3.3, 0, 4.8, 1.9, 43], units: liquid, serving: [1, "glass"] },
  { name: "Curd", aliases: ["curd"], per100: [61, 3.5, 4.7, 3.3, 0, 4.7, 2.1, 46], units: GRAVY, serving: [1, "katori"] },
  { name: "Ghee", aliases: ["ghee"], per100: [876, 0.3, 0, 99.5, 0, 0, 61.9, 2], units: { tbsp: 13, tsp: 4.3 }, serving: [1, "tsp"] },
  { name: "Sugar", aliases: ["sugar"], per100: [387, 0, 100, 0, 0, 99.8, 0, 1], units: { tbsp: 12.5, tsp: 4.2 }, serving: [1, "tsp"] },

  { name: "Banana", aliases: ["banana"], per100: [89, 1.1, 22.8, 0.3, 2.6, 12.2, 0.1, 1], units: { piece: 118 }, serving: [1, "piece"] },
  { name: "Apple", aliases: ["apple"], per100: [52, 0.3, 13.8, 0.2, 2.4, 10.4, 0, 1], units: { piece: 182 }, serving: [1, "piece"] },
  { name: "Orange", aliases: ["orange"], per100: [47, 0.9, 11.8, 0.1, 2.4, 9.4, 0, 0], units: { piece: 131 }, serving: [1, "piece"] },
  { name: "Onion", aliases: ["onion", "raw onion"], per100: [40, 1.1, 9.3, 0.1, 1.7, 4.2, 0, 4], units: { piece: 110 }, serving: [0.5, "piece"] },
  { name: "Tomato", aliases: ["tomato", "raw tomato"], per100: [18, 0.9, 3.9, 0.2, 1.2, 2.6, 0, 5], units: { piece: 91 }, serving: [1, "piece"] },
  { name: "Cucumber", aliases: ["cucumber"], per100: [15, 0.7, 3.6, 0.1, 0.5, 1.7, 0, 2], units: volume(0.43), serving: [100, "g"] },
  { name: "Almonds", aliases: ["almond", "badam"], per100: [579, 21.2, 21.6, 49.9, 12.5, 4.4, 3.8, 1], units: { piece: 1.2 }, serving: [10, "piece"] },
  { name: "Peanuts", aliases: ["peanut", "roasted peanut", "moongfali"], per100: [587, 24.4, 21.3, 49.7, 8.4, 4.9, 7.7, 6], units: { piece: 1, tbsp: 9 }, serving: [30, "g"] },
  { name: "Peanut butter", aliases: ["peanut butter"], per100: [598, 22.2, 22.3, 51.4, 5, 10.5, 10.3, 426], units: { tbsp: 16, tsp: 5.3 }, serving: [1, "tbsp"] },
];

export const staples = (): (Omit<KnownFood, "keys"> & { aliases: string[] })[] =>
  STAPLES.map(({ name, aliases, per100, units, serving: [count, unit], note }) => {
    const [calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg] = per100;
    const item: Item = {
      name, quantity: "100 g", grams: 100, assumption: null,
      calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg,
    };
    const all = { g: 1, ...units };
    return { aliases, item, units: all, usual: { count, unit }, note: note ?? "Typical values" };
  });
