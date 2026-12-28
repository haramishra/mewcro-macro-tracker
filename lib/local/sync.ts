import { readOutbox, readOwner } from "./db";
import { supabaseRemote, type Remote } from "./remote";
import { loadStaples } from "./staples";
import { forgetEverything, getData, markRefused, markSent, onOtherTab, reload, replaceAll } from "./store";

/**
 * "idle" is before the first answer.
 * "unreachable" is no connection or no answer, and is tried again by itself.
 * "new" is signed in without a profile, so onboarding comes first.
 */
export type SyncState = "idle" | "synced" | "unreachable" | "signed-out" | "new";

let syncState: SyncState = "idle";
const listeners = new Set<() => void>();
export const getSyncState = () => syncState;
export function subscribeSync(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function report(next: SyncState) {
  syncState = next;
  for (const listener of listeners) listener();
}

/** One tab at a time. Otherwise one could read the server just before another one changes it. */
const alone = <T>(work: () => Promise<T>): Promise<T> =>
  typeof navigator !== "undefined" && navigator.locks
    ? (navigator.locks.request("mewcro-sync", work) as Promise<T>)
    : work();

/** Sends what is queued, oldest first, then takes the server's rows if asked. The last save to a row wins. */
export async function syncWith(remote: Remote, { pull }: { pull: boolean }): Promise<SyncState> {
  const userId = await remote.userId();
  if (!userId) return "signed-out";
  const owner = await readOwner();
  // Someone else has signed in on this browser.
  if (owner && owner !== userId) {
    await forgetEverything();
    pull = true;
  }
  for (const change of await readOutbox()) {
    if (change.problem) continue;
    const problem = await remote.push(change, userId);
    await (problem ? markRefused(change, problem) : markSent(change));
  }
  if (!pull) return "synced";
  const server = await remote.pull();
  await replaceAll(server, userId);
  return server.profile.size > 0 ? "synced" : "new";
}

const FIRST_RETRY_MS = 5_000;
const LAST_RETRY_MS = 5 * 60_000;
/** Coming back to the app sooner than this doesn't load everything again. */
const FRESH_MS = 60_000;

let running = false;
let again = false;
/** Stays true until it has worked. */
let wantsPull = true;
let pulledAt = 0;
let retryIn = FIRST_RETRY_MS;
let retry: ReturnType<typeof setTimeout> | undefined;

/** Never throws, and there's no need to wait for it. */
export async function sync({ pull = false } = {}): Promise<void> {
  wantsPull ||= pull;
  if (running) {
    again = true;
    return;
  }
  running = true;
  clearTimeout(retry);
  try {
    do {
      again = false;
      const pulling = wantsPull;
      if (!navigator.onLine) throw new Error("Offline");
      const result = await alone(() => syncWith(supabaseRemote, { pull: pulling }));
      if (pulling && (result === "synced" || result === "new")) {
        wantsPull = false;
        pulledAt = Date.now();
      }
      retryIn = FIRST_RETRY_MS;
      report(result);
    } while (again);
  } catch {
    report("unreachable");
    retry = setTimeout(sync, retryIn);
    retryIn = Math.min(LAST_RETRY_MS, retryIn * 2);
  }
  running = false;
}

/** Signing out. Waits for a sync that is under way, which could otherwise put everything back. */
export const forgetDevice = () => alone(forgetEverything);

/** Shows what this device has, then keeps it in step with the server. Returns how to stop. */
export function startSync(onError: (error: unknown) => void): () => void {
  reload().then(() => {
    sync({ pull: true });
    // After the person's own data, so a long list doesn't hold up the first screen.
    loadStaples();
  }, onError);

  const online = () => {
    sync({ pull: true });
    loadStaples();
  };
  const offline = () => report("unreachable");
  const visible = () => {
    if (document.visibilityState !== "visible") return;
    sync({ pull: Date.now() - pulledAt > FRESH_MS });
    loadStaples();
  };
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  document.addEventListener("visibilitychange", visible);
  // Without data left, that tab has signed out, and this one has to find out.
  const stopListening = onOtherTab(() => void reload().then(() => void (getData() ?? sync()), onError));
  return () => {
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
    document.removeEventListener("visibilitychange", visible);
    stopListening();
    clearTimeout(retry);
  };
}
