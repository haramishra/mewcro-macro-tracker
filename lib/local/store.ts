import type { Food, Profile, WeighIn } from "../schemas";
import type { StoredMeal } from "../tables";
import {
  clearAll,
  editOutbox,
  queueKey,
  readAll,
  replaceTables,
  settle,
  writeChanges,
  type Change,
  type Queued,
  type Snapshot,
  type Tables,
} from "./db";

/**
 * Everything the screens show. It lives in memory so they never wait, and in IndexedDB so it's
 * there next time and offline. The server is brought up to date afterwards, by sync.ts.
 */
export type Data = {
  profile: Profile;
  /** Oldest first. */
  meals: StoredMeal[];
  /** By name. */
  foods: Food[];
  /** Oldest first. */
  weighIns: WeighIn[];
};

type State = Snapshot & {
  /** Null until this device has a profile, so before the first sync. */
  data: Data | null;
};

let state: State | null = null;
/** Goes up with every change made in this tab. */
let revision = 0;
const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const getData = () => state?.data ?? null;
const NOTHING_QUEUED: Snapshot["outbox"] = new Map();
export const getOutbox = () => state?.outbox ?? NOTHING_QUEUED;

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function toData({ profile, meals, foods, weigh_ins }: Tables): Data | null {
  const plan = profile.get("me");
  if (!plan) return null;
  return {
    profile: plan,
    meals: [...meals.values()].sort(
      (a, b) => compare(a.eaten_on, b.eaten_on) || compare(a.created_at, b.created_at) || compare(a.id, b.id)
    ),
    foods: [...foods.values()].sort((a, b) => a.name.localeCompare(b.name) || compare(a.id, b.id)),
    weighIns: [...weigh_ins.values()].sort((a, b) => compare(a.weighed_on, b.weighed_on)),
  };
}

function show(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

// One at a time and in order, so a read always includes the writes made before it.
let last: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work);
  last = next.catch(() => {});
  return next;
}

const otherTabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("mewcro");
export const onOtherTab = (listener: () => void) => {
  otherTabs?.addEventListener("message", listener);
  return () => otherTabs?.removeEventListener("message", listener);
};

/** Shows what IndexedDB has. */
export async function reload(): Promise<void> {
  while (true) {
    const before = revision;
    const snapshot = await inOrder(readAll);
    // A change made in the meantime isn't in what was read.
    if (before !== revision) continue;
    return show({ ...snapshot, data: toData(snapshot.tables) });
  }
}

let seq = 0;

/** Shows the changes at once. Resolves when they are stored and in line for the server. */
export async function commit(changes: Change[]): Promise<void> {
  if (!state) throw new Error("Nothing is loaded yet");
  seq = Math.max(Date.now(), seq + 1);
  const queued: Queued[] = changes.map((change) => ({ ...change, seq, stamp: newId() }));

  const tables = { ...state.tables };
  const outbox = new Map(state.outbox);
  for (const change of queued) {
    const table = new Map<string, unknown>(tables[change.table]);
    if (change.row) table.set(change.key, change.row);
    else table.delete(change.key);
    Object.assign(tables, { [change.table]: table });
    outbox.set(queueKey(change), change);
  }
  revision++;
  show({ tables, outbox, data: toData(tables) });

  try {
    await inOrder(() => writeChanges(queued));
  } catch (error) {
    await reload();
    throw error;
  }
  otherTabs?.postMessage("changed");
}

/** Runs a change to IndexedDB that didn't come from the person, then shows the result everywhere. False means nothing changed. */
async function update<T>(work: () => Promise<T>): Promise<T> {
  const value = await inOrder(work);
  if (value !== false) {
    await reload();
    otherTabs?.postMessage("changed");
  }
  return value;
}

/** Only the outbox changes here, so the rows on screen don't have to be read again. */
async function settled(sent: Queued, problem?: string): Promise<void> {
  await inOrder(() => settle(sent, problem));
  otherTabs?.postMessage("changed");
  if (state?.outbox.get(queueKey(sent))?.stamp !== sent.stamp) return;
  const outbox = new Map(state.outbox);
  if (problem) outbox.set(queueKey(sent), { ...sent, problem });
  else outbox.delete(queueKey(sent));
  revision++;
  show({ ...state, outbox });
}
export const markSent = (sent: Queued) => settled(sent);
export const markRefused = settled;

export const replaceAll = (server: Tables, owner: string) => update(() => replaceTables(server, owner));
export const forgetEverything = () => update(clearAll);

/** Puts refused changes back in line. */
export const retryRefused = () =>
  update(() => editOutbox((queued) => (queued.problem ? { ...queued, problem: undefined } : queued)));
/** Gives refused changes up. The next sync brings back what the server has. */
export const dropRefused = () => update(() => editOutbox((queued) => (queued.problem ? null : queued)));

/** Chosen here and not by the server, so sending a new row twice can't save it twice. */
export const newId = (): string =>
  // crypto.randomUUID is missing on plain http, such as a phone opening the dev server.
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) =>
    (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(digit) / 4)))).toString(16)
  );
