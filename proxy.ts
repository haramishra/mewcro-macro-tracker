import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends signed-out visitors to /login, and signed-in ones away from it and /signup. Only when a page is
 * opened: the session cookie lasts a minute, and Clerk can only renew it then. Anything else, such as the
 * service worker fetching the screens, can look signed out when it isn't. Those screens are empty, and
 * everything that returns someone's data checks who is asking itself.
 */
export const proxy = clerkMiddleware(
  async (auth, request) => {
    if (!isPageOpening(request)) return;
    const { userId } = await auth();
    if (Boolean(userId) === isAuthPage(request)) {
      return NextResponse.redirect(new URL(userId ? "/" : "/login", request.url));
    }
  },
  { signInUrl: "/login", signUpUrl: "/signup" }
);

/** Also the steps below them, such as /signup/verify-email-address. */
const isAuthPage = (request: NextRequest) => /^\/(login|signup)(\/|$)/.test(request.nextUrl.pathname);

/** The same test Clerk uses to decide if it can renew the session. */
function isPageOpening(request: NextRequest) {
  const destination = request.headers.get("sec-fetch-dest");
  if (destination) return destination === "document";
  return request.headers.get("accept")?.startsWith("text/html") ?? false;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|staples/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
