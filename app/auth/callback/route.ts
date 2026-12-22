import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Where the emailed sign-in link lands. Trades its one-time code for a session. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) redirect("/login?problem=link");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  // "/" sends new users to onboarding.
  redirect(error ? "/login?problem=link" : "/");
}
