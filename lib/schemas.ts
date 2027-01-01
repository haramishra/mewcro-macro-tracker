import * as z from "zod";
import { isIsoDate, todayIso } from "./dates";

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export const MAX_MEAL_TEXT = 1000;

const amount = z.number().min(0);
const isoDate = z.string().refine(isIsoDate, "Use a real date");
const pastDate = isoDate.refine((date) => date <= todayIso(), "The date can't be in the future");

export const itemSchema = z.object({
  name: z.string(),
  quantity: z.string().describe("As the person described it, such as '2 rotis' or '1 katori'"),
  grams: amount.describe("Estimated edible weight in grams, or ml for drinks"),
  calories: amount,
  protein_g: amount,
  carbs_g: amount.describe("Total carbohydrate, fiber included"),
  fat_g: amount,
  fiber_g: amount,
  sugar_g: amount,
  saturated_fat_g: amount,
  sodium_mg: amount,
  assumption: z.string().nullable().describe("What was assumed, or null"),
  // The person's own words for it, so it can be logged without AI next time. Older meals don't have it.
  said: z.string().optional(),
});

const analyzedItemSchema = itemSchema.extend({
  said: z
    .string()
    .describe("The food in the person's own words with spelling fixed and no amount, such as 'dal' or 'small fries'"),
  saved_food: amount.nullable().describe("The number of the saved food this is, or null when it isn't one"),
});

/** What Gemini must return. Also used to build its response schema. */
export const analysisSchema = z.object({
  is_food: z.boolean(),
  meals: z
    .array(
      z.object({
        title: z.string().describe("Short name, such as 'Dal, rice and curd'"),
        meal_type: z.enum(MEAL_TYPES),
        eaten_on: isoDate.describe("YYYY-MM-DD"),
        items: z.array(analyzedItemSchema),
      })
    )
    .describe("One entry per meal described, in the order eaten"),
});

export const mealInputSchema = z.object({
  id: z.uuid().optional(),
  raw_text: z.string().trim().min(1).max(MAX_MEAL_TEXT),
  title: z.string().trim().min(1).max(200),
  meal_type: z.enum(MEAL_TYPES),
  eaten_on: pastDate,
  items: z.array(itemSchema).min(1, "A meal needs at least one item").max(60),
});

const between = (min: number, max: number, error: string) => z.number({ error }).min(min, error).max(max, error);

export const aboutSchema = z.object({
  sex: z.enum(["male", "female"], { error: "Choose one" }),
  birth_date: z.string().refine((d) => isIsoDate(d) && d > "1900-01-01" && d < todayIso(), "Enter your birth date"),
  height_cm: between(100, 250, "Enter a height between 100 and 250 cm"),
  activity_level: z.enum(["sedentary", "light", "moderate", "very_active", "extra_active"], { error: "Choose one" }),
});

export const weightSchema = z
  .object({
    start_weight_kg: between(25, 400, "Enter a weight between 25 and 400 kg"),
    goal_weight_kg: between(25, 400, "Enter a weight between 25 and 400 kg"),
    start_date: pastDate,
  })
  .refine((w) => w.goal_weight_kg < w.start_weight_kg, {
    path: ["goal_weight_kg"],
    error: "The goal has to be lower than your starting weight",
  });

const maintenance_calories = between(800, 8000, "Enter a number between 800 and 8,000").int("Use a whole number");

export const maintenanceSchema = z.object({ maintenance_calories });

export const energySchema = z
  .object({
    maintenance_calories,
    deficit_calories: between(0, 8000, "Enter 0 or more").int("Use a whole number"),
  })
  .refine((e) => e.deficit_calories < e.maintenance_calories, {
    path: ["deficit_calories"],
    error: "The deficit has to be smaller than your maintenance",
  });

const grams = between(0, 1500, "Enter 0 or more grams");
export const macroSchema = z.object({ protein_g: grams, carbs_g: grams, fat_g: grams, fiber_g: grams });

export const profileSchema = aboutSchema.and(weightSchema).and(energySchema).and(macroSchema);

export const weighInSchema = z.object({
  weighed_on: pastDate,
  weight_kg: between(25, 400, "Enter a weight between 25 and 400 kg"),
});

const labelAmount = between(0, 10000, "Enter 0 or more");
const optionalAmount = labelAmount.nullable();

/** A food the person uses often. Numbers are per serving. Null means the label doesn't say. */
export const foodSchema = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1, "Enter a name").max(100, "Use 100 characters or fewer"),
    serving_name: z.string().trim().min(1, "Enter a serving, such as scoop").max(40, "Use 40 characters or fewer"),
    serving_grams: between(0.1, 5000, "Enter a weight between 0.1 and 5,000 g"),
    calories: labelAmount,
    protein_g: labelAmount,
    carbs_g: labelAmount,
    fat_g: labelAmount,
    fiber_g: optionalAmount,
    sugar_g: optionalAmount,
    saturated_fat_g: optionalAmount,
    sodium_mg: optionalAmount,
    /** Where its numbers are from: typed in or checked by the person, a scanned packet, or a logged meal. Missing means "label". */
    source: z.enum(["label", "scan", "meal"]).optional(),
    barcode: z.string().nullable().optional(),
    /** The person's own words for it, when it came from a meal. */
    said: z.string().min(1).max(100).nullable().optional(),
  })
  .refine((f) => (f.sugar_g ?? 0) <= f.carbs_g, { path: ["sugar_g"], error: "Sugar can't be more than carbs" })
  .refine((f) => (f.saturated_fat_g ?? 0) <= f.fat_g, {
    path: ["saturated_fat_g"],
    error: "Saturated fat can't be more than fat",
  });

export type FoodInput = z.infer<typeof foodSchema>;
export type Food = FoodInput & { id: string };
export type NewFood = Omit<FoodInput, "id">;
export type AnalyzedItem = z.infer<typeof analyzedItemSchema>;
export type Item = z.infer<typeof itemSchema>;
export type MealType = (typeof MEAL_TYPES)[number];
export type MealInput = z.infer<typeof mealInputSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type WeighInInput = z.infer<typeof weighInSchema>;
/** There is one per date, so the date is also what identifies it. */
export type WeighIn = WeighInInput;
