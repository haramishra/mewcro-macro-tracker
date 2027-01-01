import { getToken } from "@clerk/nextjs";
import { WEIGHT_TRACKING } from "../features";
import { sessionSettled, userIdIn } from "../session";
import { createClient } from "../supabase/client";
import { fetchFoods, fetchMeals, fetchProfile, fetchWeighIns } from "../tables";
import type { Queued, Tables } from "./db";

/** What syncing needs from the server. Every call throws when there was no usable answer, and is tried again later. */
export type Remote = {
  /** Null when signed out. */
  userId: () => Promise<string | null>;
  /** Null when it worked. Otherwise why the server will never take this change as it is. */
  push: (change: Queued, userId: string) => Promise<string | null>;
  pull: () => Promise<Tables>;
};

/** What makes a row the same row, in each table. */
const CONFLICT = { meals: "id", foods: "id", weigh_ins: "user_id,weighed_on", profile: "user_id" } as const;
const KEY_COLUMN = { meals: "id", foods: "id", weigh_ins: "weighed_on", profile: "user_id" } as const;

/** Talks to Supabase straight from the browser. Row level security keeps everyone to their own rows. */
export const supabaseRemote: Remote = {
  async userId() {
    // Throws without a connection, so being offline never looks like being signed out.
    let token = await getToken();
    if (!token && window.Clerk) {
      await sessionSettled(window.Clerk);
      token = await getToken();
    }
    return token ? userIdIn(token) : null;
  },

  async push({ table, key, row }, userId) {
    const rows = createClient().from(table);
    const { error, status } = row
      ? await rows.upsert({ ...row, user_id: userId }, { onConflict: CONFLICT[table] })
      : await rows.delete().eq("user_id", userId).eq(KEY_COLUMN[table], key);
    if (!error) return null;
    // These can work later: no connection, an expired session, too many requests, or a server in trouble.
    if (status < 400 || status >= 500 || [401, 408, 429].includes(status)) throw new Error(error.message);
    if (error.code !== "23505" || table !== "foods") return error.message;
    // Another device added it first. Nobody asked for this one, so there's nothing to report, and the next pull replaces it.
    if (row?.source === "scan" || row?.source === "meal") return null;
    return "You already have a food with that name.";
  },

  async pull() {
    const supabase = createClient();
    const [profile, meals, foods, weighIns] = await Promise.all([
      fetchProfile(supabase),
      fetchMeals(supabase),
      fetchFoods(supabase),
      WEIGHT_TRACKING ? fetchWeighIns(supabase) : [],
    ]);
    return {
      profile: new Map(profile ? [["me", profile]] : []),
      meals: new Map(meals.map((meal) => [meal.id, meal])),
      foods: new Map(foods.map((food) => [food.id, food])),
      weigh_ins: new Map(weighIns.map((entry) => [entry.weighed_on, entry])),
    };
  },
};
