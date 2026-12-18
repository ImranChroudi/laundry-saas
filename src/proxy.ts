import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/**
 * Next 16 "proxy" (formerly middleware).
 *
 * Clerk owns the session: `clerkMiddleware()` validates the session cookie and
 * exposes the auth context to server components/actions via `auth()`.
 *
 * Route-level authorization is enforced in `src/lib/auth/guard.ts` (it needs a
 * database lookup to resolve the Clerk user to a `profiles` row, which is too
 * expensive to do in the proxy). This proxy only handles Clerk's session
 * handshake and cookie refresh.
 *
 * It also forwards the request path to server components as `x-pathname`,
 * because layouts do not receive the current URL. The admin layout uses it to
 * keep a brand-new organization on the first-branch setup page.
 */
export const proxy = clerkMiddleware((_auth, request) => {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  return NextResponse.next({ request: { headers: requestHeaders } });
});

// Run on every route except Next internals and static assets.
export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
