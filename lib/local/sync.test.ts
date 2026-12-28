import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayIso } from "../dates";
import type { Food, MealInput, Profile } from "../schemas";
import type { StoredMeal } from "../tables";
import { deleteMeal, saveFood, saveMeal, saveWeighIn, updateMaintenance } from "./actions";
import { readAll, type Queued, type Tables } from "./db";
import type { Remote } from "./remote";
import { dropRefused, forgetEverything, getData, getOutbox, reload, retryRefused } from "./store";
import { syncWith } from "./sync";

// The actions start a sync of their own. Offline, it leaves the queue to these tests.
vi.stubGlobal("navigator", { onLine: false });

const profile = {
  sex: "male", birth_date: "1990-01-01", height_cm: 175, activity_level: "light", start_weight_kg: 80, start_date: "2026-01-01",
  goal_weight_kg: 70, maintenance_calories: 2400, deficit_calories: 500, protein_g: 140, carbs_g: 180, fat_g: 60, fiber_g: 30,
} satisfies Profile;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const input = (title: string, calories = 100): MealInput => ({
  raw_text: title,
  title,
  meal_type: "lunch",
  eaten_on: todayIso(),
  items: [
    { name: title, quantity: "1", grams: 100, calories, protein_g: 1, carbs_g: 1, fat_g: 1, fiber_g: 1, sugar_g: 1, saturated_fat_g: 1, sodium_mg: 1, assumption: null },
  ],
});
const food = (name: string): Omit<Food, "id"> => ({
  name, serving_name: "scoop", serving_grams: 30, calories: 120, protein_g: 24, carbs_g: 3, fat_g: 1,
  fiber_g: null, sugar_g: null, saturated_fat_g: null, sodium_mg: null,
});

/** A server that keeps rows as Supabase does. `before` runs ahead of each call and can throw. */
function server(user: string | null = "me") {
  const tables: Tables = { profile: new Map([["me", profile]]), meals: new Map(), foods: new Map(), weigh_ins: new Map() };
  const pushed: Queued[] = [];
  const before = { push: (async () => {}) as (change: Queued) => Promise<string | null | void>, pull: async () => {} };
  const remote: Remote = {
    userId: async () => user,
    push: async (change) => {
      const problem = await before.push(change);
      if (problem) return problem;
      pushed.push(change);
      const table = tables[change.table] as Map<string, unknown>;
      if (change.row) table.set(change.key, change.row);
      else table.delete(change.key);
      return null;
    },
    pull: async () => {
      const copy = structuredClone(tables);
      await before.pull();
      return copy;
    },
  };
  return { tables, pushed, before, remote };
}
const titles = () => getData()?.meals.map((meal) => meal.title);
const sync = (remote: Remote, pull = true) => syncWith(remote, { pull });

let home: ReturnType<typeof server>;
beforeEach(async () => {
  await reload();
  await forgetEverything();
  home = server();
  await sync(home.remote);
});

describe("local changes", () => {
  it("shows a meal at once, before it is stored or sent", async () => {
    const saving = saveMeal(input("Dal"));
    expect(titles()).toEqual(["Dal"]);
    expect(await saving).toEqual({ ok: true });
    expect(home.pushed).toEqual([]);
  });

  it("still has the meal and the queue after a restart", async () => {
    await saveMeal(input("Dal"));
    const stored = await readAll();
    expect([...stored.tables.meals.values()].map((meal) => meal.title)).toEqual(["Dal"]);
    expect(stored.outbox.size).toBe(1);
  });

  it("queues one change per row, with its latest state", async () => {
    await saveMeal(input("Dal"), id(1));
    await saveMeal({ ...input("Dal and rice", 300), id: id(1) });
    await sync(home.remote, false);
    expect(home.pushed).toHaveLength(1);
    expect(home.pushed[0].row).toMatchObject({ title: "Dal and rice", calories: 300 });
    expect(getOutbox().size).toBe(0);
  });

  it("keeps the order of the day when a meal is edited", async () => {
    await saveMeal(input("First"), id(9));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await saveMeal(input("Second"), id(1));
    await saveMeal({ ...input("First, edited"), id: id(9) });
    expect(titles()).toEqual(["First, edited", "Second"]);
  });

  it("refuses what the server would refuse", async () => {
    expect(await saveMeal({ ...input("Dal"), items: [] })).toMatchObject({ ok: false });
    expect(await saveMeal({ ...input("Dal"), id: id(7) })).toEqual({ ok: false, error: "That meal no longer exists." });
    await saveFood(food("Whey"));
    expect(await saveFood(food("whey"))).toEqual({ ok: false, error: 'You already have a food called "whey".' });
    expect(getOutbox().size).toBe(1);
  });

  it("moves a weigh-in to its new date", async () => {
    await saveWeighIn({ weighed_on: "2026-01-02", weight_kg: 80 });
    await saveWeighIn({ weighed_on: "2026-01-03", weight_kg: 80 }, "2026-01-02");
    expect(getData()!.weighIns).toEqual([{ weighed_on: "2026-01-03", weight_kg: 80 }]);
    await sync(home.remote);
    expect([...home.tables.weigh_ins.keys()]).toEqual(["2026-01-03"]);
  });

  it("changes only the maintenance in the plan", async () => {
    await updateMaintenance(2300);
    await sync(home.remote);
    expect(home.tables.profile.get("me")).toEqual({ ...profile, maintenance_calories: 2300 });
  });
});

describe("syncing", () => {
  const theirs = (title: string, n: number): StoredMeal =>
    ({ ...input(title), id: id(n), calories: 1, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0, created_at: "2026-01-01T00:00:00+00:00" });

  it("takes in what another device added and deleted", async () => {
    home.tables.meals.set(id(1), theirs("Added elsewhere", 1));
    await sync(home.remote);
    expect(titles()).toEqual(["Added elsewhere"]);
    home.tables.meals.clear();
    await sync(home.remote);
    expect(titles()).toEqual([]);
  });

  it("doesn't touch what's on screen when nothing changed", async () => {
    await saveMeal(input("Dal"));
    await sync(home.remote);
    const before = getData();
    await sync(home.remote);
    expect(getData()).toBe(before);
  });

  it("keeps everything queued when the connection drops, and sends it later", async () => {
    await saveMeal(input("One"), id(1));
    await saveMeal(input("Two"), id(2));
    home.before.push = async (change) => {
      if (change.key === id(2)) throw new Error("Failed to fetch");
    };
    await expect(sync(home.remote)).rejects.toThrow();
    expect([...getOutbox().keys()]).toEqual([`meals/${id(2)}`]);
    expect(titles()).toEqual(["One", "Two"]);

    home.before.push = async () => {};
    await sync(home.remote);
    expect(home.tables.meals.size).toBe(2);
    expect(getOutbox().size).toBe(0);
  });

  it("doesn't lose a meal logged while the server's rows are loading", async () => {
    home.before.pull = async () => void (await saveMeal(input("Meanwhile"), id(1)));
    await sync(home.remote);
    expect(titles()).toEqual(["Meanwhile"]);
    expect(getOutbox().size).toBe(1);
  });

  it("doesn't bring back a meal deleted while the server's rows are loading", async () => {
    await saveMeal(input("Dal"), id(1));
    await sync(home.remote);
    home.before.pull = async () => void (await deleteMeal(id(1)));
    await sync(home.remote);
    expect(titles()).toEqual([]);
    home.before.pull = async () => {};
    await sync(home.remote);
    expect(home.tables.meals.size).toBe(0);
  });

  it("sends an edit made while the version before it was on its way", async () => {
    await saveMeal(input("Dal"), id(1));
    home.before.push = async () => {
      home.before.push = async () => {};
      await saveMeal({ ...input("Dal, edited"), id: id(1) });
    };
    await sync(home.remote, false);
    expect(getOutbox().size).toBe(1);
    await sync(home.remote);
    expect(home.tables.meals.get(id(1))?.title).toBe("Dal, edited");
    expect(titles()).toEqual(["Dal, edited"]);
  });

  it("sets a refused change aside without holding up the rest", async () => {
    await saveMeal(input("Refused"), id(1));
    await saveMeal(input("Fine"), id(2));
    home.before.push = async (change) => (change.key === id(1) ? "No thanks" : null);
    await sync(home.remote);
    expect([...home.tables.meals.keys()]).toEqual([id(2)]);
    expect(getOutbox().get(`meals/${id(1)}`)?.problem).toBe("No thanks");
    expect(titles()).toEqual(["Refused", "Fine"]);

    home.before.push = async () => {};
    await retryRefused();
    await sync(home.remote);
    expect(home.tables.meals.size).toBe(2);
  });

  it("goes back to the server's version when a refused change is dropped", async () => {
    await saveMeal(input("Dal"), id(1));
    await sync(home.remote);
    await saveMeal({ ...input("Refused edit"), id: id(1) });
    home.before.push = async () => "No thanks";
    await sync(home.remote);
    await dropRefused();
    await sync(home.remote);
    expect(titles()).toEqual(["Dal"]);
    expect(getOutbox().size).toBe(0);
  });

  it("never sends one person's changes, or shows them, to another", async () => {
    await saveMeal(input("Mine"));
    const other = server("someone else");
    await sync(other.remote, false);
    expect(other.pushed).toEqual([]);
    expect(titles()).toEqual([]);
  });

  it("keeps everything when signed out", async () => {
    await saveMeal(input("Dal"));
    expect(await sync(server(null).remote)).toBe("signed-out");
    expect(titles()).toEqual(["Dal"]);
    expect(getOutbox().size).toBe(1);
  });

  it("says when there is no profile yet", async () => {
    await forgetEverything();
    home.tables.profile.clear();
    expect(await sync(home.remote)).toBe("new");
    expect(getData()).toBeNull();
  });
});
