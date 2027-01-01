import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import { todayIso } from "../dates";
import { toProduct } from "../products";
import { indexFoods } from "../quick-log";
import type { Item, Profile } from "../schemas";
import { staples } from "../staples";
import { deleteMeal, saveMeal, saveScanned } from "./actions";
import { forgetEverything, getData, getOutbox, reload, replaceAll } from "./store";

vi.stubGlobal("navigator", { onLine: false });
vi.mock("./staples", () => ({ getStaples: () => indexFoods(staples()), loadStaples: () => {} }));

const item = (name: string): Item => ({
  name, quantity: "1 piece", grams: 100, calories: 170, protein_g: 10, carbs_g: 10, fat_g: 10,
  fiber_g: 1, sugar_g: 1, saturated_fat_g: 1, sodium_mg: 1, assumption: null,
});
const names = () => getData()?.foods.map(({ name, source }) => [name, source]);

beforeEach(async () => {
  await reload();
  await forgetEverything();
  await replaceAll(
    { profile: new Map([["me", {} as Profile]]), meals: new Map(), foods: new Map(), weigh_ins: new Map() },
    "me"
  );
});

it("saves the new foods of a meal with it, once", async () => {
  const meal = { raw_text: "x", title: "x", meal_type: "lunch" as const, eaten_on: todayIso(), items: [item("Rice"), item("Dragonfruit tart")] };
  expect(await saveMeal(meal)).toEqual({ ok: true });
  expect(names()).toEqual([["Dragonfruit tart", "meal"]]);
  expect(getOutbox().size).toBe(2);
  await saveMeal(meal);
  expect(names()).toHaveLength(1);
  await deleteMeal(getData()!.meals[0].id);
  expect(names()).toHaveLength(1);
});

it("saves a scanned packet once", async () => {
  const result = toProduct("8901058851298", {
    product: { product_name: "Sev", nutriments: { "energy-kcal_100g": 170, proteins_100g: 10, carbohydrates_100g: 10, fat_100g: 10 } },
  });
  if (!result.ok) throw new Error(result.error);
  await saveScanned(result.product);
  await saveScanned({ ...result.product, per100: { ...result.product.per100, name: "Sev, renamed" } });
  expect(names()).toEqual([["Sev", "scan"]]);
});
