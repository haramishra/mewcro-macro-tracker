import { createHash } from "node:crypto";
import type { StapleList } from "./local/staples";
import { foodKey, type KnownFood } from "./quick-log";
import type { Item } from "./schemas";

/**
 * Everyday foods that can be logged without AI, before the person has logged them once.
 * After that their own numbers win. See known-foods.ts.
 *
 * Only for app/staples, which devices download into IndexedDB. See local/staples.ts. Importing this in a component
 * would put the whole list in the app's code. Add foods here and deploy, and devices pick them up.
 *
 * Numbers are per 100 g as eaten: calories, protein, carbs with fiber, fat, fiber, sugar,
 * saturated fat, sodium in mg.
 * Sources: USDA FoodData Central (SR Legacy, and FNDDS for foods as eaten), and the Indian Nutrient Databank (INDB) for
 * cooked dishes. INDB leaves fiber out of carbs, so it is added here. Its numbers include
 * the oil in the recipe. Dishes noted as rough estimates come from food trackers and recipe sites.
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
const ESTIMATE = "Rough estimate, recipes vary";
const DRY = "Dry weight, before cooking";
const RAW = "Raw weight, no oil counted";
const BOILED = "Boiled, no oil counted";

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
  { name: "Aloo gobi", aliases: ["potato cauliflower"], per100: [106, 1.9, 9, 8.1, 3, 0.4, 1, 255], units: SABZI, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Aloo matar", aliases: ["potato matar"], per100: [101, 3.5, 13.3, 5.1, 3.6, 1.9, 0.6, 155], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Bhindi sabzi", aliases: ["bhindi", "bhindi sabzi", "bhindi fry"], per100: [111, 1.8, 8.1, 9.3, 3.6, 1.4, 1.2, 93], units: SABZI, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Palak paneer", aliases: ["palak paneer"], per100: [78, 4, 6.3, 4.8, 1.9, 2.6, 1.6, 167], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Matar paneer", aliases: ["matar paneer"], per100: [135, 6.6, 12.6, 7.8, 3.3, 3.9, 2.2, 157], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },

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

  // Calories and protein are from the person who asked for it. The rest follows USDA's sweet roll.
  { name: "Sweet bun", aliases: ["sweet bun"], per100: [300, 7, 53.6, 6.4, 3.1, 15.4, 3, 253], units: { piece: 54 }, serving: [1, "piece"] },
  { name: "Pav", aliases: ["pav", "bun", "burger bun"], per100: [279, 9.8, 50.1, 3.9, 1.8, 7.3, 0.8, 494], units: { piece: 44 }, serving: [1, "piece"] },
  // INDB counts all the oil in the pan for deep-fried food, so puri, vada and samosa are from USDA's survey foods.
  { name: "Puri", aliases: ["puri"], per100: [409, 6.8, 39.2, 24.9, 3.5, 0.2, 3.3, 170], units: { piece: 36 }, serving: [2, "piece"], note: "Deep fried" },
  { name: "Medu vada", aliases: ["vada", "medu vada"], per100: [266, 12.8, 33.2, 9.7, 5.8, 1.3, 1.3, 315], units: { piece: 30 }, serving: [2, "piece"], note: "Deep fried" },
  { name: "Samosa", aliases: ["samosa", "potato samosa"], per100: [310, 5.1, 33.2, 17.5, 1.8, 1.3, 4.4, 388], units: { piece: 100 }, serving: [1, "piece"], note: "Deep fried" },
  { name: "Naan", aliases: ["naan"], per100: [286, 8.1, 53.7, 5, 1.9, 5.6, 2.7, 326], units: { piece: 53 }, serving: [1, "piece"] },
  { name: "Aloo paratha", aliases: ["potato paratha", "potato parantha"], per100: [205, 3.7, 28.1, 10.2, 4.2, 1.2, 1.2, 127], units: { piece: 93 }, serving: [1, "piece"] },
  { name: "Paneer paratha", aliases: ["paneer paratha", "paneer parantha"], per100: [263, 8, 28.3, 14.6, 4, 3.8, 3.4, 143], units: { piece: 85 }, serving: [1, "piece"] },
  { name: "Idli", aliases: ["idli", "idly"], per100: [128, 6.4, 25, 0.3, 5.8, 1.9, 0.1, 252], units: { piece: 38 }, serving: [2, "piece"] },
  { name: "Dosa", aliases: ["dosa"], per100: [210, 5.7, 37, 4, 1.8, 0.3, 0.6, 309], units: { piece: 80 }, serving: [1, "piece"] },
  { name: "Masala dosa", aliases: ["masala dosa"], per100: [165, 3.3, 22.1, 7.8, 2.5, 1.3, 1, 191], units: { piece: 210 }, serving: [1, "piece"] },
  { name: "Oats", aliases: ["oat", "rolled oat", "dry oat", "raw oat"], per100: [379, 13.2, 67.7, 6.5, 10.1, 1, 1.1, 6], units: { cup: 81, tbsp: 5 }, serving: [40, "g"], note: "Dry weight, before cooking" },
  { name: "Cornflakes", aliases: ["cornflake", "corn flake"], per100: [384, 5.9, 88, 0.9, 2.7, 7.8, 0.2, 571], units: { cup: 28 }, serving: [1, "cup"], note: "Without milk" },
  { name: "Pasta", aliases: ["pasta", "boiled pasta"], per100: [158, 5.8, 30.9, 0.9, 1.8, 0.6, 0.2, 1], units: { cup: 124 }, serving: [1, "cup"], note: "Cooked weight, no sauce or oil counted" },
  { name: "Instant noodles", aliases: ["instant noodle", "maggi", "maggi noodle"], per100: [440, 10.2, 60.3, 17.6, 2.9, 2, 8.1, 1855], units: { packet: 70 }, serving: [1, "packet"], note: "Dry weight, with the flavour packet" },

  { name: "Veg pulao", aliases: ["pulao", "veg pulao", "vegetable pulao"], per100: [113, 2.7, 20.2, 3.3, 2.7, 1.4, 0.4, 188], units: RICE, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Veg biryani", aliases: ["veg biryani", "vegetable biryani"], per100: [175, 3.2, 21.9, 9.5, 3.3, 2.1, 1.3, 184], units: RICE, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Chole", aliases: ["chole", "chana masala", "chickpea curry"], per100: [163, 6.1, 24.7, 6.8, 4.7, 4.8, 0.8, 358], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Rajma", aliases: ["rajma", "rajma curry", "rajma masala"], per100: [144, 6, 22.2, 5.8, 5.8, 2.5, 0.7, 355], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Boiled chana", aliases: ["boiled chana", "boiled chickpea", "boiled chole", "boiled kabuli chana"], per100: [164, 8.9, 27.4, 2.6, 7.6, 4.8, 0.3, 7], units: volume(0.68), serving: [1, "katori"] },
  { name: "Baingan bharta", aliases: ["baingan bharta", "baingan bhartha"], per100: [65, 1.4, 7.7, 4.5, 3.3, 1.8, 0.6, 132], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Fish curry", aliases: ["fish curry"], per100: [111, 8.8, 5.7, 6.7, 1.9, 2, 1.6, 185], units: GRAVY, serving: [1, "katori"], note: "Fish and gravy, no bone" },
  { name: "Cucumber raita", aliases: ["raita", "cucumber raita"], per100: [59, 4, 7.2, 2.1, 0.9, 5.2, 1.3, 190], units: GRAVY, serving: [1, "katori"] },
  { name: "Omelette", aliases: ["omelet"], per100: [185, 11.6, 0.9, 15, 0, 0.2, 4.5, 248], units: { piece: 110 }, serving: [1, "piece"], note: "Two eggs, cooked with fat" },

  // From IFCT 2017, as quoted online. USDA's paneer has more sugar than carbs. Saturated fat is milk's share of the fat.
  { name: "Paneer", aliases: ["paneer", "raw paneer"], per100: [305, 18.9, 2.4, 24.8, 0, 2.4, 14.3, 185], units: {}, serving: [100, "g"], note: "Plain, no oil counted" },
  { name: "Tofu", aliases: ["tofu", "raw tofu"], per100: [78, 9, 2.9, 4.2, 0.9, 0.6, 0.8, 12], units: {}, serving: [100, "g"], note: "Plain, no oil counted" },
  // Soya chunks are defatted soy flour, pressed and dried.
  { name: "Soya chunks", aliases: ["soya chunk", "soy chunk"], per100: [327, 51.5, 33.9, 1.2, 17.5, 16.4, 0.1, 20], units: {}, serving: [50, "g"], note: "Dry weight, before soaking" },
  { name: "Cheese slice", aliases: ["cheese", "processed cheese"], per100: [366, 18.1, 4.8, 30.7, 0, 2.3, 18.1, 1671], units: { piece: 21, slice: 21 }, serving: [1, "slice"] },
  { name: "Butter", aliases: ["butter", "salted butter"], per100: [717, 0.8, 0.1, 81.1, 0, 0.1, 51.4, 643], units: { tbsp: 14.2, tsp: 4.7 }, serving: [1, "tsp"] },
  { name: "Cooking oil", aliases: ["oil", "cooking oil", "sunflower oil", "vegetable oil"], per100: [884, 0, 0, 100, 0, 0, 10.1, 0], units: { tbsp: 13.6, tsp: 4.5 }, serving: [1, "tsp"] },
  { name: "Honey", aliases: ["honey"], per100: [304, 0.3, 82.4, 0, 0.2, 82.1, 0, 4], units: { tbsp: 21, tsp: 7 }, serving: [1, "tsp"] },

  { name: "Potato chips", aliases: ["chip", "potato chip"], per100: [532, 6.4, 53.8, 34, 3.1, 0.3, 3.4, 527], units: { piece: 1.3 }, serving: [28, "g"] },
  { name: "Banana chips", aliases: ["banana chip"], per100: [531, 2.3, 63.8, 29.6, 3.5, 0.9, 8.3, 202], units: { piece: 0.84, cup: 38 }, serving: [28, "g"], note: "Salted, not sweet" },
  { name: "French fries", aliases: ["fries", "french fries"], per100: [312, 3.4, 41.4, 14.7, 3.8, 0.3, 2.3, 210], units: {}, serving: [117, "g"] },
  { name: "Popcorn", aliases: ["popcorn"], per100: [387, 12.9, 77.8, 4.5, 14.5, 0.9, 0.6, 8], units: { cup: 8 }, serving: [3, "cup"], note: "Plain, no butter or oil counted" },
  { name: "Papad", aliases: ["papad", "roasted papad"], per100: [371, 25.6, 59.9, 3.2, 18.6, 0, 1.1, 1745], units: { piece: 9 }, serving: [1, "piece"], note: "Roasted, not fried" },
  { name: "Murmura", aliases: ["murmura", "puffed rice"], per100: [402, 6.3, 89.8, 0.5, 1.7, 0, 0.1, 3], units: { cup: 14 }, serving: [1, "cup"] },
  { name: "Roasted chana", aliases: ["roasted chana", "bhuna chana"], per100: [378, 20.5, 63, 6, 12.2, 10.7, 0.6, 24], units: {}, serving: [30, "g"] },
  // From NIFTEM's report on popped makhana. Fiber is from packets.
  { name: "Makhana", aliases: ["makhana", "roasted makhana", "fox nut"], per100: [358, 8.7, 79.8, 0.5, 7.6, 0, 0.1, 5], units: {}, serving: [30, "g"], note: "Plain, no ghee or oil counted" },
  { name: "Biscuit", aliases: ["biscuit", "sweet biscuit"], per100: [381, 5.9, 51.4, 17.7, 1.1, 21.8, 10.8, 133], units: { piece: 14 }, serving: [2, "piece"] },
  { name: "Marie biscuit", aliases: ["marie", "marie biscuit"], per100: [406, 7, 70.5, 10.6, 3.5, 21.2, 5.3, 370], units: { piece: 5.6 }, serving: [3, "piece"] },
  // Not "milk chocolate", which would also match "chocolate milk".
  { name: "Milk chocolate", aliases: ["chocolate", "chocolate bar"], per100: [535, 7.7, 59.4, 29.7, 3.4, 51.5, 18.5, 79], units: {}, serving: [20, "g"] },
  { name: "Vanilla ice cream", aliases: ["ice cream", "vanilla ice cream"], per100: [207, 3.5, 23.6, 11, 0.7, 21.2, 6.8, 80], units: { scoop: 66, cup: 132 }, serving: [1, "scoop"] },
  { name: "Ladoo", aliases: ["ladoo", "besan ladoo"], per100: [411, 6.9, 46.7, 22.2, 4, 29.8, 11.4, 140], units: { piece: 60 }, serving: [1, "piece"] },
  { name: "Gajar halwa", aliases: ["carrot halwa"], per100: [173, 3.1, 21.2, 9.7, 2.7, 16.9, 5.4, 40], units: GRAVY, serving: [1, "katori"] },

  { name: "Cashews", aliases: ["cashew", "kaju", "cashew nut"], per100: [553, 18.2, 30.2, 43.9, 3.3, 5.9, 7.8, 12], units: { piece: 1.6 }, serving: [10, "piece"] },
  { name: "Walnuts", aliases: ["walnut", "akhrot"], per100: [654, 15.2, 13.7, 65.2, 6.7, 2.6, 6.1, 2], units: { piece: 4 }, serving: [5, "piece"], note: "A piece is one whole walnut, shelled" },
  { name: "Pistachios", aliases: ["pistachio", "pista"], per100: [560, 20.2, 27.2, 45.3, 10.6, 7.7, 5.9, 1], units: { piece: 0.6 }, serving: [20, "piece"], note: "Weight without shells, unsalted" },
  { name: "Raisins", aliases: ["raisin", "kishmish"], per100: [299, 3.3, 79.3, 0.2, 4.5, 65.2, 0.1, 26], units: { piece: 0.5, tbsp: 9 }, serving: [1, "tbsp"] },
  { name: "Dates", aliases: ["date", "khajur", "khajoor"], per100: [282, 2.5, 75, 0.4, 8, 63.4, 0, 2], units: { piece: 7.1 }, serving: [2, "piece"], note: "Weight without the seed" },
  { name: "Dried figs", aliases: ["anjeer", "dry fig"], per100: [249, 3.3, 63.9, 0.9, 9.8, 47.9, 0.1, 10], units: { piece: 8.4 }, serving: [2, "piece"] },
  { name: "Mixed nuts", aliases: ["mixed nut", "dry fruit", "mixed dry fruit"], per100: [607, 19.5, 22.4, 53.5, 6.4, 5, 8, 4], units: {}, serving: [30, "g"], note: "Nuts only, no raisins or dates" },
  { name: "Pumpkin seeds", aliases: ["pumpkin seed"], per100: [559, 30.2, 10.7, 49, 6, 1.4, 8.7, 7], units: { tbsp: 8 }, serving: [1, "tbsp"] },
  { name: "Chia seeds", aliases: ["chia", "chia seed"], per100: [486, 16.5, 42.1, 30.7, 34.4, 0, 3.3, 16], units: { tbsp: 12, tsp: 4 }, serving: [1, "tbsp"] },
  { name: "Coconut", aliases: ["coconut", "fresh coconut"], per100: [354, 3.3, 15.2, 33.5, 9, 6.2, 29.7, 20], units: { piece: 45, cup: 80, tbsp: 5 }, serving: [1, "piece"] },

  // No "piece" for mango: USDA's weighs 336 g, far more than an Indian one.
  { name: "Mango", aliases: ["mango"], per100: [60, 0.8, 15, 0.4, 1.6, 13.7, 0.1, 1], units: volume(0.69), serving: [1, "cup"], note: "Weight without skin and seed" },
  { name: "Papaya", aliases: ["papaya"], per100: [43, 0.5, 10.8, 0.3, 1.7, 7.8, 0.1, 8], units: volume(0.6), serving: [1, "cup"], note: "Weight without skin and seeds" },
  { name: "Grapes", aliases: ["grape"], per100: [69, 0.7, 18.1, 0.2, 0.9, 15.5, 0.1, 2], units: { ...volume(0.63), piece: 4.9 }, serving: [1, "cup"] },
  { name: "Watermelon", aliases: ["watermelon"], per100: [30, 0.6, 7.5, 0.1, 0.4, 6.2, 0, 1], units: volume(0.63), serving: [1, "cup"], note: "Weight without the rind" },
  { name: "Guava", aliases: ["guava"], per100: [68, 2.5, 14.3, 0.9, 5.4, 8.9, 0.3, 2], units: { piece: 55, cup: 165 }, serving: [1, "piece"] },
  { name: "Pomegranate", aliases: ["pomegranate"], per100: [83, 1.7, 18.7, 1.2, 4, 13.7, 0.1, 3], units: volume(0.72), serving: [1, "katori"], note: "Weight of the seeds only" },

  // Grains, flours and pulses, weighed dry. From USDA, which only has whole moong, masoor, toor and urad, so
  // split dals without skin have less fiber. Sugar for toor and urad is a guess.
  { name: "Rice, raw", aliases: ["raw rice", "dry rice", "raw white rice", "raw basmati rice"], per100: [365, 7.1, 80, 0.7, 1.3, 0.1, 0.2, 5], units: volume(0.77), serving: [50, "g"], note: DRY },
  { name: "Brown rice, raw", aliases: ["raw brown rice", "dry brown rice"], per100: [367, 7.5, 76.2, 3.2, 3.6, 0.7, 0.6, 5], units: volume(0.77), serving: [50, "g"], note: DRY },
  { name: "Atta", aliases: ["atta", "wheat flour", "whole wheat flour"], per100: [340, 13.2, 72, 2.5, 10.7, 0.4, 0.4, 2], units: volume(0.5), serving: [50, "g"], note: DRY },
  { name: "Maida", aliases: ["maida", "white flour", "refined flour"], per100: [364, 10.3, 76.3, 1, 2.7, 0.3, 0.2, 2], units: volume(0.52), serving: [50, "g"], note: DRY },
  { name: "Besan", aliases: ["besan", "chickpea flour"], per100: [387, 22.4, 57.8, 6.7, 10.8, 10.8, 0.7, 64], units: volume(0.38), serving: [50, "g"], note: DRY },
  { name: "Suji", aliases: ["suji", "raw suji", "dry suji"], per100: [360, 12.7, 72.8, 1.1, 3.9, 0.3, 0.1, 1], units: volume(0.7), serving: [50, "g"], note: DRY },
  { name: "Dalia, raw", aliases: ["raw dalia", "dry dalia"], per100: [342, 12.3, 75.9, 1.3, 12.5, 0.4, 0.2, 17], units: volume(0.58), serving: [50, "g"], note: DRY },
  { name: "Boiled dalia", aliases: ["boiled dalia"], per100: [83, 3.1, 18.6, 0.2, 4.5, 0.1, 0, 5], units: volume(0.76), serving: [1, "katori"], note: BOILED },
  { name: "Quinoa, raw", aliases: ["raw quinoa", "dry quinoa"], per100: [368, 14.1, 64.2, 6.1, 7, 0.9, 0.7, 5], units: volume(0.71), serving: [50, "g"], note: DRY },
  { name: "Quinoa", aliases: ["quinoa", "boiled quinoa"], per100: [120, 4.4, 21.3, 1.9, 2.8, 0.9, 0.2, 7], units: volume(0.77), serving: [1, "katori"], note: BOILED },
  { name: "Pasta, raw", aliases: ["raw pasta", "dry pasta"], per100: [371, 13, 74.7, 1.5, 3.2, 2.7, 0.3, 6], units: volume(0.4), serving: [50, "g"], note: DRY },
  { name: "Chole, dry", aliases: ["raw chole", "dry chole", "raw chana", "dry chana", "raw chickpea", "dry chickpea", "raw kabuli chana", "dry kabuli chana"], per100: [378, 20.5, 63, 6, 12.2, 10.7, 0.6, 24], units: volume(0.83), serving: [50, "g"], note: DRY },
  { name: "Rajma, dry", aliases: ["raw rajma", "dry rajma", "raw kidney bean", "dry kidney bean"], per100: [333, 23.6, 60, 0.8, 24.9, 2.2, 0.1, 24], units: volume(0.77), serving: [50, "g"], note: DRY },
  { name: "Boiled rajma", aliases: ["boiled rajma", "boiled kidney bean"], per100: [127, 8.7, 22.8, 0.5, 6.4, 0.3, 0.1, 1], units: volume(0.74), serving: [1, "katori"], note: BOILED },
  { name: "Dried peas", aliases: ["dry pea", "dry green pea", "dry white pea", "raw dry pea", "split pea"], per100: [364, 23.1, 61.6, 3.9, 22.2, 3.1, 0.4, 5], units: volume(0.82), serving: [50, "g"], note: DRY },
  { name: "Boiled dried peas", aliases: ["boiled dry pea", "boiled dry green pea", "boiled dry white pea", "boiled white pea", "boiled split pea"], per100: [118, 8.3, 21.1, 0.4, 8.3, 2.9, 0.1, 2], units: volume(0.82), serving: [1, "katori"], note: BOILED },
  { name: "Toor dal, dry", aliases: ["raw dal", "dry dal", "raw toor dal", "dry toor dal"], per100: [343, 21.7, 62.8, 1.5, 15, 3, 0.3, 17], units: volume(0.85), serving: [50, "g"], note: DRY },
  { name: "Moong dal, dry", aliases: ["raw moong", "dry moong", "raw moong dal", "dry moong dal"], per100: [347, 23.9, 62.6, 1.1, 16.3, 6.6, 0.3, 15], units: volume(0.86), serving: [50, "g"], note: DRY },
  { name: "Boiled moong", aliases: ["boiled moong", "boiled moong dal"], per100: [105, 7, 19.2, 0.4, 7.6, 2, 0.1, 2], units: volume(0.84), serving: [1, "katori"], note: BOILED },
  { name: "Masoor dal, dry", aliases: ["raw masoor", "dry masoor", "raw masoor dal", "dry masoor dal", "raw lentil", "dry lentil"], per100: [352, 24.6, 63.4, 1.1, 10.7, 2, 0.2, 6], units: volume(0.8), serving: [50, "g"], note: DRY },
  { name: "Boiled masoor", aliases: ["boiled masoor", "boiled masoor dal", "boiled lentil"], per100: [116, 9, 20.1, 0.4, 7.9, 1.8, 0.1, 2], units: volume(0.82), serving: [1, "katori"], note: BOILED },
  { name: "Urad dal, dry", aliases: ["raw urad", "dry urad", "raw urad dal", "dry urad dal"], per100: [341, 25.2, 59, 1.6, 18.3, 6.5, 0.1, 38], units: volume(0.86), serving: [50, "g"], note: DRY },
  { name: "Lobia, dry", aliases: ["raw lobia", "dry lobia"], per100: [336, 23.5, 60, 1.3, 10.6, 6.9, 0.3, 16], units: volume(0.7), serving: [50, "g"], note: DRY },
  { name: "Boiled lobia", aliases: ["boiled lobia"], per100: [116, 7.7, 20.8, 0.5, 6.5, 3.3, 0.1, 4], units: volume(0.71), serving: [1, "katori"], note: BOILED },
  { name: "Soybeans, dry", aliases: ["raw soybean", "dry soybean"], per100: [446, 36.5, 30.2, 19.9, 9.3, 7.3, 2.9, 2], units: volume(0.78), serving: [50, "g"], note: DRY },
  { name: "Boiled soybeans", aliases: ["boiled soybean"], per100: [172, 18.2, 8.4, 9, 6, 3, 1.3, 1], units: volume(0.72), serving: [1, "katori"], note: BOILED },

  // Vegetables from USDA, raw and boiled. The plain name is the way it is mostly eaten without oil.
  // Spinach and raw mushroom have calories counted from their macros, with fiber at 2 per gram. USDA's are 2 to 4
  // lower, which would show "Check this" on them.
  { name: "Cauliflower, raw", aliases: ["raw cauliflower"], per100: [25, 1.9, 5, 0.3, 2, 1.9, 0.1, 30], units: volume(0.45), serving: [100, "g"], note: RAW },
  { name: "Boiled cauliflower", aliases: ["cauliflower", "boiled cauliflower", "steamed cauliflower"], per100: [23, 1.8, 4.1, 0.5, 2.3, 2.1, 0.1, 15], units: volume(0.52), serving: [1, "katori"], note: BOILED },
  { name: "Green peas, raw", aliases: ["raw pea", "raw green pea", "fresh pea", "fresh green pea"], per100: [81, 5.4, 14.4, 0.4, 5.7, 5.7, 0.1, 5], units: volume(0.6), serving: [100, "g"], note: RAW },
  { name: "Green peas", aliases: ["pea", "green pea", "boiled pea", "boiled green pea", "steamed pea"], per100: [84, 5.4, 15.6, 0.2, 5.5, 5.9, 0, 3], units: volume(0.67), serving: [1, "katori"], note: BOILED },
  { name: "Potato, raw", aliases: ["raw potato"], per100: [77, 2, 17.5, 0.1, 2.1, 0.8, 0, 6], units: { ...volume(0.63), piece: 125 }, serving: [100, "g"], note: RAW },
  { name: "Cabbage, raw", aliases: ["raw cabbage"], per100: [25, 1.3, 5.8, 0.1, 2.5, 3.2, 0, 18], units: volume(0.37), serving: [100, "g"], note: RAW },
  { name: "Carrot", aliases: ["carrot", "raw carrot"], per100: [41, 0.9, 9.6, 0.2, 2.8, 4.7, 0, 69], units: { ...volume(0.46), piece: 61 }, serving: [100, "g"], note: RAW },
  { name: "Boiled carrot", aliases: ["boiled carrot", "steamed carrot"], per100: [35, 0.8, 8.2, 0.2, 3, 3.5, 0, 58], units: { ...volume(0.65), piece: 46 }, serving: [1, "katori"], note: BOILED },
  { name: "Spinach, raw", aliases: ["raw palak"], per100: [25, 2.9, 3.6, 0.4, 2.2, 0.4, 0.1, 79], units: volume(0.13), serving: [100, "g"], note: RAW },
  { name: "Boiled spinach", aliases: ["palak", "boiled palak", "steamed palak"], per100: [25, 3, 3.8, 0.3, 2.4, 0.4, 0, 70], units: volume(0.75), serving: [1, "katori"], note: BOILED },
  { name: "Broccoli, raw", aliases: ["raw broccoli"], per100: [34, 2.8, 6.6, 0.4, 2.6, 1.7, 0.1, 33], units: volume(0.37), serving: [100, "g"], note: RAW },
  { name: "Boiled broccoli", aliases: ["broccoli", "boiled broccoli", "steamed broccoli"], per100: [35, 2.4, 7.2, 0.4, 3.3, 1.4, 0.1, 41], units: volume(0.65), serving: [1, "katori"], note: BOILED },
  { name: "Green beans, raw", aliases: ["raw green bean", "raw french bean"], per100: [31, 1.8, 7, 0.2, 2.7, 3.3, 0.1, 6], units: volume(0.42), serving: [100, "g"], note: RAW },
  { name: "Boiled green beans", aliases: ["green bean", "french bean", "boiled green bean", "boiled french bean", "steamed green bean"], per100: [35, 1.9, 7.9, 0.3, 3.2, 3.6, 0.1, 1], units: volume(0.52), serving: [1, "katori"], note: BOILED },
  { name: "Bhindi, raw", aliases: ["raw bhindi"], per100: [33, 1.9, 7.5, 0.2, 3.2, 1.5, 0, 7], units: { ...volume(0.42), piece: 12 }, serving: [100, "g"], note: RAW },
  { name: "Boiled bhindi", aliases: ["boiled bhindi", "steamed bhindi"], per100: [22, 1.9, 4.5, 0.2, 2.5, 2.4, 0, 6], units: volume(0.67), serving: [1, "katori"], note: BOILED },
  { name: "Baingan, raw", aliases: ["raw baingan"], per100: [25, 1, 5.9, 0.2, 3, 3.5, 0, 2], units: volume(0.34), serving: [100, "g"], note: RAW },
  { name: "Boiled baingan", aliases: ["boiled baingan", "steamed baingan"], per100: [35, 0.8, 8.7, 0.2, 2.5, 3.2, 0, 1], units: volume(0.41), serving: [1, "katori"], note: BOILED },
  { name: "Capsicum", aliases: ["capsicum", "raw capsicum", "shimla mirch", "bell pepper"], per100: [20, 0.9, 4.6, 0.2, 1.7, 2.4, 0.1, 3], units: volume(0.62), serving: [100, "g"], note: RAW },
  { name: "Sweet potato, raw", aliases: ["raw sweet potato", "raw shakarkandi"], per100: [86, 1.6, 20.1, 0.1, 3, 4.2, 0, 55], units: { ...volume(0.55), piece: 130 }, serving: [100, "g"], note: RAW },
  { name: "Boiled sweet potato", aliases: ["sweet potato", "boiled sweet potato", "shakarkandi", "boiled shakarkandi"], per100: [76, 1.4, 17.7, 0.1, 2.5, 5.7, 0, 27], units: { ...volume(0.85), piece: 151 }, serving: [1, "katori"], note: BOILED },
  { name: "Beetroot", aliases: ["beetroot", "raw beetroot"], per100: [43, 1.6, 9.6, 0.2, 2.8, 6.8, 0, 78], units: { ...volume(0.57), piece: 82 }, serving: [100, "g"], note: RAW },
  { name: "Boiled beetroot", aliases: ["boiled beetroot", "steamed beetroot"], per100: [44, 1.7, 10, 0.2, 2, 8, 0, 77], units: { ...volume(0.71), piece: 50 }, serving: [1, "katori"], note: BOILED },
  { name: "Radish", aliases: ["radish", "raw radish"], per100: [18, 0.6, 4.1, 0.1, 1.6, 2.5, 0, 21], units: volume(0.48), serving: [100, "g"], note: RAW },
  { name: "Sweet corn, raw", aliases: ["raw corn", "raw sweet corn"], per100: [86, 3.3, 18.7, 1.4, 2, 6.3, 0.3, 15], units: volume(0.6), serving: [100, "g"], note: RAW },
  { name: "Boiled sweet corn", aliases: ["corn", "sweet corn", "boiled corn", "boiled sweet corn", "steamed corn"], per100: [96, 3.4, 21, 1.5, 2.4, 4.5, 0.2, 1], units: { ...volume(0.62), piece: 103 }, serving: [1, "katori"], note: BOILED },
  { name: "Mushroom, raw", aliases: ["raw mushroom"], per100: [26, 3.1, 3.3, 0.3, 1, 2, 0.1, 5], units: { ...volume(0.29), piece: 18 }, serving: [100, "g"], note: RAW },
  { name: "Boiled mushroom", aliases: ["mushroom", "boiled mushroom", "steamed mushroom"], per100: [28, 2.2, 5.3, 0.5, 2.2, 2.3, 0.1, 2], units: { ...volume(0.65), piece: 12 }, serving: [1, "katori"], note: BOILED },
  { name: "Pumpkin, raw", aliases: ["raw pumpkin", "raw kaddu"], per100: [26, 1, 6.5, 0.1, 0.5, 2.8, 0.1, 1], units: volume(0.48), serving: [100, "g"], note: RAW },
  { name: "Boiled pumpkin", aliases: ["boiled pumpkin", "boiled kaddu", "steamed pumpkin"], per100: [20, 0.7, 4.9, 0.1, 1.1, 2.1, 0, 1], units: volume(1.02), serving: [1, "katori"], note: BOILED },
  { name: "Garlic", aliases: ["garlic", "raw garlic"], per100: [149, 6.4, 33.1, 0.5, 2.1, 1, 0.1, 17], units: { piece: 3, tsp: 2.8 }, serving: [2, "piece"], note: "A piece is one clove" },
  { name: "Ginger", aliases: ["ginger", "raw ginger"], per100: [80, 1.8, 17.8, 0.8, 2, 1.7, 0.2, 13], units: { tsp: 2 }, serving: [5, "g"], note: RAW },

  { name: "Egg, raw", aliases: ["raw egg", "raw whole egg"], per100: [143, 12.6, 0.7, 9.5, 0, 0.4, 3.1, 142], units: { piece: 50 }, serving: [1, "piece"], note: "Weight without the shell" },
  { name: "Peanuts, raw", aliases: ["raw peanut"], per100: [567, 25.8, 16.1, 49.2, 8.5, 4.7, 6.3, 18], units: { piece: 1, tbsp: 9 }, serving: [30, "g"], note: "Raw, no oil or salt counted" },

  // More dishes from USDA's survey foods and INDB.
  { name: "Chai", aliases: ["chai", "masala chai", "milk chai"], per100: [51, 1.6, 8.9, 1.1, 0.1, 8.7, 0.6, 20], units: { ...liquid, cup: 150 }, serving: [1, "cup"], note: "With milk and sugar, 150 ml a cup" },
  { name: "Fried chicken", aliases: ["fried chicken"], per100: [288, 17.8, 12.1, 18.8, 0.6, 0.1, 4.3, 624], units: { piece: 85 }, serving: [1, "piece"], note: "Coated and deep fried. Weight without bone" },
  { name: "Tandoori chicken", aliases: ["tandoori chicken"], per100: [145, 16.3, 2.8, 7.9, 0.5, 1.6, 1, 158], units: {}, serving: [150, "g"], note: "Weight without bone" },
  { name: "Veg momo", aliases: ["veg momo", "vegetable momo", "steamed veg momo"], per100: [125, 3.5, 20.5, 3.4, 0.7, 1.2, 1, 428], units: { piece: 30 }, serving: [6, "piece"], note: "Steamed, no chutney counted" },
  { name: "Veg fried rice", aliases: ["veg fried rice", "vegetable fried rice"], per100: [174, 3.8, 32.5, 3.2, 1.1, 0.6, 0.5, 361], units: RICE, serving: [1, "cup"], note: "Cooked with oil" },
  { name: "Chicken fried rice", aliases: ["chicken fried rice"], per100: [173, 7.3, 27.6, 3.7, 0.9, 0.5, 0.7, 359], units: RICE, serving: [1, "cup"], note: "Cooked with oil" },
  { name: "Veg chowmein", aliases: ["chowmein", "chow mein", "veg chowmein"], per100: [117, 3, 15.7, 5, 2.1, 2.2, 1.4, 434], units: volume(0.92), serving: [1, "cup"], note: "Cooked with oil" },
  { name: "Veg spring roll", aliases: ["spring roll", "veg spring roll"], per100: [270, 5.6, 30, 14.1, 2.3, 5.6, 2.1, 463], units: { piece: 64 }, serving: [1, "piece"], note: "Deep fried" },
  { name: "Shahi paneer", aliases: ["shahi paneer"], per100: [156, 5.1, 8, 12.3, 1.4, 5, 7.3, 215], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  { name: "Paneer butter masala", aliases: ["paneer butter masala", "paneer makhani"], per100: [146, 7, 11.2, 8.8, 1.5, 7.5, 5.3, 151], units: GRAVY, serving: [1, "katori"], note: "Cooked with butter" },
  { name: "Kadai paneer", aliases: ["kadai paneer", "kadhai paneer"], per100: [108, 4.3, 9.4, 6.8, 2.1, 5.5, 2, 144], units: GRAVY, serving: [1, "katori"], note: "Cooked with oil" },
  // INDB leaves out most of the salt here, so sodium is a guess.
  { name: "Butter chicken", aliases: ["butter chicken"], per100: [137, 10.9, 5.1, 8.7, 1.3, 2.4, 3, 300], units: GRAVY, serving: [1, "katori"], note: "Meat and gravy, no bone" },

  // Rough estimates: the middle of what food trackers, packets and recipe sites say. Fiber, sugar,
  // saturated fat, sodium and piece weights are often guesses.
  { name: "Vada pav", aliases: ["vada pav"], per100: [243, 7.3, 32.1, 9.5, 3, 3, 1.5, 265], units: { piece: 125 }, serving: [1, "piece"], note: ESTIMATE },
  { name: "Pakoda", aliases: ["pakoda", "onion pakoda", "veg pakoda", "bhaji", "onion bhaji", "kanda bhaji"], per100: [283, 9.5, 22.5, 17, 5, 3, 2, 400], units: { piece: 20 }, serving: [4, "piece"], note: `Deep fried. ${ESTIMATE}` },
  { name: "Pav bhaji", aliases: ["pav bhaji"], per100: [140, 3.5, 20.2, 5, 2.2, 3, 2.3, 300], units: { plate: 396 }, serving: [1, "plate"], note: `Bhaji and pav together. ${ESTIMATE}` },
  { name: "Kerala parotta", aliases: ["parotta", "porotta", "kerala parotta", "malabar parotta"], per100: [330, 8, 48.5, 11.6, 2, 2, 5, 450], units: { piece: 60 }, serving: [1, "piece"], note: ESTIMATE },
  { name: "Bhatura", aliases: ["bhatura"], per100: [355, 11.3, 45.2, 14.5, 1.8, 2, 2.5, 400], units: { piece: 62 }, serving: [1, "piece"], note: `Deep fried. ${ESTIMATE}` },
  { name: "Chole bhature", aliases: ["chole bhatura"], per100: [167, 4.1, 20.3, 8.2, 3.5, 2, 1.7, 330], units: { plate: 300 }, serving: [1, "plate"], note: ESTIMATE },
  { name: "Kachori", aliases: ["kachori", "dal kachori"], per100: [380, 8, 43, 19.5, 4, 1.5, 4, 400], units: { piece: 50 }, serving: [1, "piece"], note: `Deep fried. ${ESTIMATE}` },
  { name: "Aloo tikki", aliases: ["potato tikki"], per100: [170, 2.3, 27, 5.7, 2.5, 1.5, 0.9, 350], units: { piece: 55 }, serving: [1, "piece"], note: ESTIMATE },
  { name: "Pani puri", aliases: ["pani puri", "golgappa", "golgappe", "puchka"], per100: [170, 4, 24.7, 6, 2.5, 4, 0.8, 300], units: { piece: 30, plate: 180 }, serving: [6, "piece"], note: `Filled. ${ESTIMATE}` },
  { name: "Poha", aliases: ["poha", "kanda poha", "onion poha"], per100: [157, 2.6, 24.7, 5.2, 1.5, 1, 0.8, 300], units: SABZI, serving: [1, "katori"], note: `Cooked weight. ${ESTIMATE}` },
  { name: "Upma", aliases: ["upma", "suji upma"], per100: [120, 2.7, 16.7, 5, 2.2, 1.5, 0.7, 100], units: SABZI, serving: [1, "katori"], note: ESTIMATE },
  { name: "Chicken biryani", aliases: ["chicken biryani"], per100: [163, 8.5, 16.6, 7.4, 1, 1.2, 1.8, 300], units: { ...RICE, plate: 300 }, serving: [1, "plate"], note: `Weight without bone. ${ESTIMATE}` },
  { name: "Chicken tikka", aliases: ["chicken tikka"], per100: [167, 22.5, 2.2, 7.5, 0.5, 1, 1.8, 450], units: { piece: 30 }, serving: [6, "piece"], note: `Boneless, no gravy. ${ESTIMATE}` },
  { name: "Steamed chicken momo", aliases: ["chicken momo", "steamed chicken momo"], per100: [175, 9.5, 22.5, 5.2, 1.2, 1, 1.3, 350], units: { piece: 30 }, serving: [6, "piece"], note: `No chutney counted. ${ESTIMATE}` },
  { name: "Fried chicken momo", aliases: ["fried chicken momo"], per100: [269, 9.5, 25, 14.5, 1.2, 1, 2.2, 380], units: { piece: 30 }, serving: [6, "piece"], note: `No chutney counted. ${ESTIMATE}` },
  { name: "Falooda", aliases: ["falooda"], per100: [151, 4, 21.4, 5.5, 0.5, 17, 3.2, 50], units: { ml: 1, glass: 250 }, serving: [1, "glass"], note: `With ice cream. ${ESTIMATE}` },
  { name: "Sweet lassi", aliases: ["lassi", "sweet lassi"], per100: [81, 2.1, 13.9, 1.9, 0, 13, 1.2, 40], units: liquid, serving: [1, "glass"], note: ESTIMATE },
  { name: "Kheer", aliases: ["kheer", "rice kheer"], per100: [146, 4, 23.5, 4, 0.3, 15, 2.4, 45], units: GRAVY, serving: [1, "katori"], note: ESTIMATE },
  { name: "Gulab jamun", aliases: ["gulab jamun"], per100: [300, 5.5, 48, 9.5, 0.5, 38, 4.5, 80], units: { piece: 40 }, serving: [1, "piece"], note: ESTIMATE },
  { name: "Rasgulla", aliases: ["rasgulla", "rosogolla"], per100: [240, 6, 50, 2, 0.3, 44.4, 1.2, 40], units: { piece: 50 }, serving: [1, "piece"], note: ESTIMATE },
  { name: "Jalebi", aliases: ["jalebi"], per100: [300, 4.2, 62.4, 4.3, 0.7, 42.8, 1.5, 30], units: { piece: 30 }, serving: [2, "piece"], note: ESTIMATE },
];

export const staples = (): KnownFood[] =>
  STAPLES.map(({ name, aliases, per100, units, serving: [count, unit], note }) => {
    const [calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg] = per100;
    const item: Item = {
      name, quantity: "100 g", grams: 100, assumption: null,
      calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, saturated_fat_g, sodium_mg,
    };
    const all = { g: 1, ...units };
    return { keys: aliases.map((alias) => foodKey(alias)), item, units: all, usual: { count, unit }, note: note ?? "Typical values" };
  });

/** Worked out once, at build time, because the routes that use it are static. */
export function stapleList(): StapleList {
  const foods = staples();
  return { version: createHash("sha256").update(JSON.stringify(foods)).digest("hex").slice(0, 16), foods };
}
