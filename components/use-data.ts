"use client";

import { useSyncExternalStore } from "react";
import { todayIso } from "@/lib/dates";
import { getNoStaples, getStaples, subscribeStaples } from "@/lib/local/staples";
import { getData, subscribe } from "@/lib/local/store";

const onServer = () => null;

/** Null on the server, and in the browser until this device's data is read. Screens show their fallback then. */
export const useData = () => useSyncExternalStore(subscribe, getData, onServer);

/** The starter foods. Empty until this device's copy is read. */
export const useStaples = () => useSyncExternalStore(subscribeStaples, getStaples, getNoStaples);

function onReturn(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

/** Moves on when I come back to a tab left open overnight. Only for what is shown once there is data. */
export const useToday = () => useSyncExternalStore(onReturn, () => todayIso());
