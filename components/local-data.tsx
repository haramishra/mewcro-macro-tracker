"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { plural } from "@/lib/format";
import type { Queued } from "@/lib/local/db";
import { dropRefused, getOutbox, retryRefused, subscribe } from "@/lib/local/store";
import { getSyncState, startSync, subscribeSync, sync } from "@/lib/local/sync";
import { Opening } from "./opening";
import { Button } from "./ui/button";
import { useData } from "./use-data";

const idle = () => "idle" as const;

/** Keeps this device and the server in step, and says so when they aren't. */
export function LocalData() {
  const state = useSyncExternalStore(subscribeSync, getSyncState, idle);
  const hasData = useData() !== null;
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);

  useEffect(() => startSync((error) => setFailure({ error })), []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // One left by a production build on this port would keep serving that build.
      navigator.serviceWorker.getRegistrations().then((all) => all.forEach((worker) => worker.unregister()));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    // An installed app shouldn't lose its data when the device runs low on space.
    if (window.matchMedia("(display-mode: standalone)").matches) navigator.storage?.persist?.().catch(() => {});
  }, []);

  useEffect(() => {
    if (hasData) return;
    // Full loads, so nothing of this session lingers.
    if (state === "signed-out") window.location.replace("/login");
    if (state === "new") window.location.replace("/onboarding");
  }, [state, hasData]);

  if (failure) throw failure.error;
  return (
    <>
      <Opening isReady={hasData} isUnreachable={state === "unreachable"} />
      {hasData && <Status state={state} />}
    </>
  );
}

const nameOf = ({ table, key, row }: Queued) =>
  table === "profile"
    ? "Your plan"
    : table === "weigh_ins"
      ? `The weight for ${key}`
      : row
        ? `"${"title" in row ? row.title : row.name}"`
        : `Deleting a ${table === "meals" ? "meal" : "food"}`;

/** Empty while everything is saved everywhere, which is nearly always. */
function Status({ state }: { state: ReturnType<typeof getSyncState> }) {
  const outbox = useSyncExternalStore(subscribe, getOutbox, getOutbox);
  const queued = [...outbox.values()];
  const refused = queued.filter((change) => change.problem);
  const waiting = queued.length - refused.length;

  let message = "";
  if (state === "unreachable") {
    message =
      waiting > 0
        ? `Offline. ${plural(waiting, "change")} will sync when you're back.`
        : "Offline. Anything you change is saved on this device.";
  } else if (state === "signed-out") {
    message = "You're signed out. Changes are saved on this device until you sign in.";
  }

  return (
    <>
      <div role="status" className="bg-ink text-page empty:hidden">
        {message && (
          <p className="wrap flex flex-wrap gap-x-3 py-2 text-sm">
            {message}
            {state === "signed-out" && (
              // A full load, because the login page belongs to a new session.
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a className="underline" href="/login">
                Sign in
              </a>
            )}
          </p>
        )}
      </div>
      <div role="alert">
        {refused.length > 0 && (
          <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
            <p className="min-w-0 break-words">
              {nameOf(refused[0])} couldn&apos;t be synced: {refused[0].problem}
              {refused.length > 1 && ` ${plural(refused.length - 1, "other change")} had a problem too.`}
            </p>
            <Button variant="link" size="text" onClick={() => retryRefused().then(() => sync())}>
              Try again
            </Button>
            <Button variant="link" size="text" onClick={() => dropRefused().then(() => sync({ pull: true }))}>
              Discard
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
