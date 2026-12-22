import { describe, expect, it } from "vitest";
import {
  bmr,
  calorieTarget,
  dateAtRate,
  maintenanceFrom,
  plannedGoalDate,
  planWarnings,
  suggestMacros,
  weeklyLossKg,
} from "./plan";

describe("BMR and maintenance", () => {
  it("uses Mifflin-St Jeor for each sex", () => {
    expect(bmr({ sex: "male", kg: 80, cm: 180, age: 30 })).toBe(1780);
    expect(bmr({ sex: "female", kg: 65, cm: 165, age: 30 })).toBe(1370.25);
  });

  it("applies the activity multiplier", () => {
    expect(maintenanceFrom(1780, "sedentary")).toBe(2136);
    expect(maintenanceFrom(1780, "light")).toBe(2448);
    expect(maintenanceFrom(1780, "moderate")).toBe(2759);
    expect(maintenanceFrom(1780, "very_active")).toBe(3071);
    expect(maintenanceFrom(1780, "extra_active")).toBe(3382);
  });

  it("subtracts the deficit to get the target", () => {
    expect(calorieTarget({ maintenance_calories: 2400, deficit_calories: 500 })).toBe(1900);
  });
});

describe("macro suggestions", () => {
  it("splits the target", () => {
    // protein 1.6*80 = 128, fat 27% of 1900 / 9 = 57, carbs (1900 - 512 - 513) / 4 = 218.75, fiber 26.6
    expect(suggestMacros(80, 1900)).toEqual({ protein_g: 128, fat_g: 57, carbs_g: 219, fiber_g: 27 });
  });

  it("never suggests negative carbs", () => {
    expect(suggestMacros(200, 1000).carbs_g).toBe(0);
  });
});

describe("planned pace", () => {
  it("turns a daily deficit into weekly loss", () => {
    expect(weeklyLossKg(550)).toBeCloseTo(0.5);
  });

  it("finds the goal date", () => {
    // 5 kg * 7700 / 500 = 77 days
    expect(plannedGoalDate("2026-01-01", 5, 500)).toBe("2026-03-19");
    expect(plannedGoalDate("2026-01-01", 5, 0)).toBeNull();
    expect(plannedGoalDate("2026-01-01", 0, 500)).toBe("2026-01-01");
  });

  it("gives no date for a gain or a near-zero pace", () => {
    expect(dateAtRate("2026-01-01", 5, -0.1)).toBeNull();
    expect(dateAtRate("2026-01-01", 5, 1e-12)).toBeNull();
  });
});

describe("plan warnings", () => {
  const base = { maintenance: 2136, bmr: 1780, kg: 80 };

  it("stays quiet for a moderate plan", () => {
    expect(planWarnings({ ...base, deficit: 350 })).toMatchObject({ belowBmr: false, tooFast: false });
  });

  it("flags a target below BMR and suggests a deficit that clears it", () => {
    const result = planWarnings({ ...base, deficit: 500 });
    expect(result).toEqual({ belowBmr: true, tooFast: false, suggestedDeficit: 350 });
    expect(planWarnings({ ...base, deficit: result.suggestedDeficit }).belowBmr).toBe(false);
  });

  it("flags losing more than 1% of body weight a week", () => {
    // 1% of 60 kg a week is a 660 kcal daily deficit
    const plan = { maintenance: 3000, bmr: 1500, kg: 60 };
    expect(planWarnings({ ...plan, deficit: 660 }).tooFast).toBe(false);
    expect(planWarnings({ ...plan, deficit: 700 })).toEqual({ belowBmr: false, tooFast: true, suggestedDeficit: 660 });
  });
});
