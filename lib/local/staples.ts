import { indexFoods, type FoodIndex, type KnownFood } from "../quick-log";
import { readStaples, readStaplesVersion, writeStaples } from "./db";

/** What app/staples serves. The version changes with the foods. */
export type StapleList = { version: string; foods: KnownFood[] };

/**
 * The starter foods, the same for everyone. They are kept in IndexedDB so the list can grow without
 * making the app slower to open. The index is made once and stays in memory, so reading a meal never waits.
 */
const NONE: FoodIndex = indexFoods([]);
let index = NONE;
const listeners = new Set<() => void>();
export const getStaples = () => index;
export const getNoStaples = () => NONE;
export function subscribeStaples(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function show(foods: KnownFood[]) {
  index = indexFoods(foods);
  for (const listener of listeners) listener();
}

async function load<T>(what: "version" | "foods"): Promise<T> {
  const response = await fetch(`/staples/${what}`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`The server answered ${response.status}`);
  return response.json();
}

let isLatest = false;

/** Shows the foods on this device, then gets the latest list if it's a different one. Tried again until it works once. */
export async function loadStaples(): Promise<void> {
  if (isLatest) return;
  try {
    if (index === NONE) {
      const stored = await readStaples();
      if (stored.length > 0) show(stored);
    }
    const [{ version }, have] = await Promise.all([load<{ version: string }>("version"), readStaplesVersion()]);
    if (version !== have) {
      const latest = await load<StapleList>("foods");
      show(latest.foods);
      await writeStaples(latest);
    }
    isLatest = true;
  } catch {
    // Offline. What this device has still works, and foods it doesn't know go to AI.
  }
}
