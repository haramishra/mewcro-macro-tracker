import { addDays } from "./dates";

export const KCAL_PER_KG = 7700;

export const ACTIVITY_LEVELS = {
  sedentary: { multiplier: 1.2, label: "Sedentary", description: "Desk job, little or no exercise." },
  light: { multiplier: 1.375, label: "Light", description: "Light exercise or long walks 1 to 3 days a week." },
  moderate: { multiplier: 1.55, label: "Moderate", description: "Proper exercise 3 to 5 days a week." },
  very_active: { multiplier: 1.725, label: "Very active", description: "Hard exercise 6 or 7 days a week." },
  extra_active: { multiplier: 1.9, label: "Extra active", description: "Physical job, or training twice a day." },
} as const;

export type ActivityLevel = keyof typeof ACTIVITY_LEVELS;
export type Sex = "male" | "female";

/** Mifflin-St Jeor. */
export function bmr(body: { sex: Sex; kg: number; cm: number; age: number }): number {
  return 10 * body.kg + 6.25 * body.cm - 5 * body.age + (body.sex === "male" ? 5 : -161);
}

export function maintenanceFrom(bmrKcal: number, level: ActivityLevel): number {
  return Math.round(bmrKcal * ACTIVITY_LEVELS[level].multiplier);
}

export function calorieTarget(plan: { maintenance_calories: number; deficit_calories: number }): number {
  return plan.maintenance_calories - plan.deficit_calories;
}

export function weeklyLossKg(deficit: number): number {
  return (deficit * 7) / KCAL_PER_KG;
}

export function suggestMacros(kg: number, targetCalories: number) {
  const protein_g = Math.round(1.6 * kg);
  const fat_g = Math.round((0.27 * targetCalories) / 9);
  const carbs_g = Math.max(0, Math.round((targetCalories - 4 * protein_g - 9 * fat_g) / 4));
  const fiber_g = Math.round((14 * targetCalories) / 1000);
  return { protein_g, carbs_g, fat_g, fiber_g };
}

/** When the planned deficit reaches the goal. Null when it never does. */
export function plannedGoalDate(from: string, kgToLose: number, deficit: number): string | null {
  if (kgToLose <= 0) return from;
  return dateAtRate(from, kgToLose, deficit / KCAL_PER_KG);
}

/** Null for no loss, or a pace so slow the date means nothing (over 10 years). */
export function dateAtRate(from: string, kgToLose: number, kgPerDay: number): string | null {
  if (!(kgPerDay > 0)) return null;
  const days = Math.ceil(Number((kgToLose / kgPerDay).toFixed(6)));
  return days > 3650 ? null : addDays(from, days);
}

/**
 * Flags a target below BMR or a loss above 1% of body weight a week, with a
 * smaller deficit (rounded down to 10) that clears both.
 */
export function planWarnings(plan: { maintenance: number; deficit: number; bmr: number; kg: number }) {
  const belowBmr = plan.maintenance - plan.deficit < plan.bmr;
  const tooFast = weeklyLossKg(plan.deficit) > 0.01 * plan.kg;
  const largest = Math.min(plan.maintenance - plan.bmr, (0.01 * plan.kg * KCAL_PER_KG) / 7);
  return { belowBmr, tooFast, suggestedDeficit: Math.max(0, Math.floor(largest / 10) * 10) };
}
