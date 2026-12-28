"use server";

import { redirect } from "next/navigation";
import type { Result } from "@/lib/local/actions";
import { profileSchema, type Profile } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string): Result => ({ ok: false, error });

/** End of onboarding: saves the plan and the first weigh-in. */
export async function createProfile(input: Profile): Promise<Result> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return fail("You're signed out. Open the login page in another tab, sign in, then try again here.");
  }
  const userId = data.claims.sub;
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  // The weigh-in goes first: if the profile then fails, a retry repeats it safely.
  const { error: weighInError } = await supabase
    .from("weigh_ins")
    .upsert(
      { user_id: userId, weighed_on: parsed.data.start_date, weight_kg: parsed.data.start_weight_kg },
      { onConflict: "user_id,weighed_on" }
    );
  if (weighInError) return fail(`Couldn't save your weight: ${weighInError.message}`);
  const { error } = await supabase.from("profile").upsert({ ...parsed.data, user_id: userId });
  if (error) return fail(`Couldn't save your plan: ${error.message}`);
  redirect("/");
}
