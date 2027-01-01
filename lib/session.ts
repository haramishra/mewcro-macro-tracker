/** The user a session token belongs to. Only reads it: Supabase and Clerk are the ones that check it. */
export function userIdIn(token: string): string {
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(payload)).sub;
}

type Session = { id: string } | null | undefined;
type Clerk = { addListener: (listener: (now: { session?: Session }) => void) => () => void };

declare global {
  interface Window {
    /** Here once Clerk's script has loaded. */
    Clerk?: Clerk;
  }
}

/**
 * Waits while Clerk switches sessions. It opens the app before it is done signing someone in, and until then the
 * session is undefined, which looks like being signed out. Null is really signed out.
 */
export function sessionSettled(clerk: Clerk): Promise<void> {
  return new Promise((resolve) => {
    // Clerk calls this right away with what it has now, before there is a way to stop listening.
    const stop = clerk.addListener(({ session }) => {
      if (session === undefined) return;
      resolve();
      queueMicrotask(() => stop());
    });
  });
}
