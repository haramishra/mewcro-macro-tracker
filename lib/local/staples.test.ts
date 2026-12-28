import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import type { KnownFood } from "../quick-log";
import type { StapleList } from "./staples";

const food = (name: string, calories = 100): KnownFood => ({
  keys: [name.toLowerCase()],
  item: { name, quantity: "100 g", grams: 100, assumption: null, calories, protein_g: 1, carbs_g: 1, fat_g: 1, fiber_g: 1, sugar_g: 1, saturated_fat_g: 1, sodium_mg: 1 },
  units: { g: 1 },
  usual: { count: 100, unit: "g" },
  note: "Typical values",
});
const online = (list: StapleList) => vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.endsWith("version") ? { version: list.version } : list)));
const offline = () => vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

/** The app as it is after being opened again: nothing in memory, IndexedDB as it was left. */
async function open() {
  vi.resetModules();
  const staples = await import("./staples");
  await staples.loadStaples();
  return { ...staples, names: () => [...staples.getStaples().foods.values()].map(({ item }) => item.name) };
}

beforeEach(async () => {
  online({ version: "1", foods: [food("Rice"), food("Dal")] });
  await open();
});

it("has the foods offline once they were downloaded", async () => {
  offline();
  expect((await open()).names().sort()).toEqual(["Dal", "Rice"]);
});

it("replaces the list when the version changes", async () => {
  online({ version: "2", foods: [food("Rice", 130), food("Poha")] });
  await open();
  offline();
  const { names, getStaples } = await open();
  expect(names().sort()).toEqual(["Poha", "Rice"]);
  expect(getStaples().foods.get("rice")?.item.calories).toBe(130);
});

it("keeps them when the person signs out", async () => {
  await (await import("./db")).clearAll();
  offline();
  expect((await open()).names()).toHaveLength(2);
});

it("tries again until it has worked, and then stops asking", async () => {
  offline();
  const { loadStaples } = await open();
  online({ version: "3", foods: [food("Upma")] });
  await loadStaples();
  await loadStaples();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("doesn't download the list again when it hasn't changed", async () => {
  await open();
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(["/staples/version", "/staples/foods", "/staples/version"]);
});
