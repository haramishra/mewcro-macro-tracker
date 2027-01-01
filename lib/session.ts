/** The user a session token belongs to. Only reads it: Supabase and Clerk are the ones that check it. */
export function userIdIn(token: string): string {
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(payload)).sub;
}
