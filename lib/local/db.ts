import type { KnownFood } from "../quick-log";
import type { Food, Profile, WeighIn } from "../schemas";
import type { StoredMeal } from "../tables";
import type { StapleList } from "./staples";

/** What each table holds. Meals and foods are kept by id, weigh-ins by date, and the one profile under "me". */
type Rows = { meals: StoredMeal; foods: Food; weigh_ins: WeighIn; profile: Profile };
export type Table = keyof Rows;
export type Tables = { [T in Table]: Map<string, Rows[T]> };

/** One row as it should be from now on. Null deletes it. */
export type Change = { [T in Table]: { table: T; key: string; row: Rows[T] | null } }[Table];

/**
 * A change the server doesn't have yet. There is at most one for each row, because only
 * its latest state matters. `stamp` tells a change apart from a later one to the same row.
 */
export type Queued = Change & { seq: number; stamp: string; problem?: string };

export const TABLES = ["meals", "foods", "weigh_ins", "profile"] as const;
export const queueKey = ({ table, key }: Pick<Change, "table" | "key">) => `${table}/${key}`;

/** The person's own data. Signing out clears it. */
const STORES = [...TABLES, "outbox", "meta"];
/** The starter foods, by their first name, and which version of the list they are. */
const STAPLES = "staples";
const STAPLES_META = "staples_meta";
const OWNER = "owner";
const VERSION = "version";

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mewcro", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of [...STORES, STAPLES, STAPLES_META]) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => (opening = null);
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

/** Everything in `work` is kept, or none of it. */
async function transact<T>(
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T>,
  stores = STORES
): Promise<T> {
  let tx: IDBTransaction;
  try {
    tx = (await open()).transaction(stores, mode);
  } catch {
    // Safari can drop the connection while the app is in the background.
    opening = null;
    tx = (await open()).transaction(stores, mode);
  }
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("The change couldn't be stored"));
  });
  try {
    const [value] = await Promise.all([work(tx), done]);
    return value;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // It has already ended.
    }
    throw error;
  }
}

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function readMap<T>(tx: IDBTransaction, name: string): Promise<Map<string, T>> {
  const store = tx.objectStore(name);
  const [keys, rows] = await Promise.all([answer(store.getAllKeys()), answer(store.getAll())]);
  return new Map(keys.map((key, i) => [String(key), rows[i] as T]));
}

async function readTables(tx: IDBTransaction): Promise<Tables> {
  const maps = await Promise.all(TABLES.map((table) => readMap(tx, table)));
  return Object.fromEntries(TABLES.map((table, i) => [table, maps[i]])) as Tables;
}

export type Snapshot = { tables: Tables; outbox: Map<string, Queued> };

export const readAll = () =>
  transact<Snapshot>("readonly", async (tx) => {
    const [tables, outbox] = await Promise.all([readTables(tx), readMap<Queued>(tx, "outbox")]);
    return { tables, outbox };
  });

/** Oldest first. Includes what other tabs have queued. */
export const readOutbox = () =>
  transact("readonly", async (tx) =>
    [...(await readMap<Queued>(tx, "outbox")).values()].sort((a, b) => a.seq - b.seq)
  );

/** Whose data this is. Undefined before the first sync. */
export const readOwner = () =>
  transact<string | undefined>("readonly", (tx) => answer(tx.objectStore("meta").get(OWNER)));

export const writeChanges = (queued: Queued[]) =>
  transact("readwrite", async (tx) => {
    const outbox = tx.objectStore("outbox");
    for (const change of queued) {
      const before = (await answer(outbox.get(queueKey(change)))) as Queued | undefined;
      if (change.row) tx.objectStore(change.table).put(change.row, change.key);
      else tx.objectStore(change.table).delete(change.key);
      // Keeps its place in line, so what was queued after it can still rely on it.
      outbox.put({ ...change, seq: before?.seq ?? change.seq }, queueKey(change));
    }
  });

/** Takes a change out of the outbox, or notes why the server refused it. Leaves a later change to the row alone. */
export const settle = (sent: Queued, problem?: string) =>
  transact("readwrite", async (tx) => {
    const outbox = tx.objectStore("outbox");
    const latest = (await answer(outbox.get(queueKey(sent)))) as Queued | undefined;
    if (latest?.stamp !== sent.stamp) return;
    if (problem) outbox.put({ ...latest, problem }, queueKey(sent));
    else outbox.delete(queueKey(sent));
  });

export const editOutbox = (edit: (queued: Queued) => Queued | null) =>
  transact("readwrite", async (tx) => {
    const outbox = tx.objectStore("outbox");
    for (const [key, queued] of await readMap<Queued>(tx, "outbox")) {
      const next = edit(queued);
      if (next === null) outbox.delete(key);
      else if (next !== queued) outbox.put(next, key);
    }
  });

/** Makes the tables match the server, with unsent changes kept on top. True when that changed anything. */
export const replaceTables = (server: Tables, owner: string) =>
  transact("readwrite", async (tx) => {
    const [local, outbox] = await Promise.all([readTables(tx), readMap<Queued>(tx, "outbox")]);
    let changed = false;
    for (const table of TABLES) {
      const wanted = new Map<string, unknown>(server[table]);
      for (const queued of outbox.values()) {
        if (queued.table !== table) continue;
        if (queued.row) wanted.set(queued.key, queued.row);
        else wanted.delete(queued.key);
      }
      const store = tx.objectStore(table);
      const have = local[table] as Map<string, unknown>;
      for (const key of have.keys()) {
        if (wanted.has(key)) continue;
        store.delete(key);
        changed = true;
      }
      for (const [key, row] of wanted) {
        if (JSON.stringify(have.get(key)) === JSON.stringify(row)) continue;
        store.put(row, key);
        changed = true;
      }
    }
    tx.objectStore("meta").put(owner, OWNER);
    return changed;
  });

export const clearAll = () =>
  transact("readwrite", async (tx) => {
    for (const store of STORES) tx.objectStore(store).clear();
  });

export const readStaples = () =>
  transact<KnownFood[]>("readonly", (tx) => answer(tx.objectStore(STAPLES).getAll()), [STAPLES]);

export const readStaplesVersion = () =>
  transact<string | undefined>("readonly", (tx) => answer(tx.objectStore(STAPLES_META).get(VERSION)), [STAPLES_META]);

export const writeStaples = ({ version, foods }: StapleList) =>
  transact(
    "readwrite",
    async (tx) => {
      const store = tx.objectStore(STAPLES);
      store.clear();
      for (const food of foods) store.put(food, food.keys[0]);
      tx.objectStore(STAPLES_META).put(version, VERSION);
    },
    [STAPLES, STAPLES_META]
  );
