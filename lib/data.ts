import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Profile } from "./schemas";
import { createClient } from "./supabase/server";
import { fetchProfile } from "./tables";

/** Redirects to /login when signed out. Null when onboarding isn't done. */
export async function loadProfile(): Promise<Profile | null> {
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  return fetchProfile(supabase);
}
