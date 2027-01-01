import "server-only";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Profile } from "./schemas";
import { createClient } from "./supabase/server";
import { fetchProfile } from "./tables";

/** Redirects to /login when signed out. Null when onboarding isn't done. */
export async function loadProfile(): Promise<Profile | null> {
  await connection();
  const { userId } = await auth();
  if (!userId) redirect("/login");
  return fetchProfile(createClient());
}
