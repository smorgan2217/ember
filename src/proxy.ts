import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isPublicPath } from "@/lib/paths";

/** Refreshes the Supabase session on every request and sends signed-out visitors to sign-in. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    // Not configured yet: let public pages render their own setup message.
    if (isPublicPath(request.nextUrl.pathname)) return response;
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });

  // Validates the session token; must run before any page reads the user.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;
  // Layout previews are only reachable when explicitly turned on (local checks), never in production.
  const previewOpen = pathname.startsWith("/preview/") && (process.env.NODE_ENV !== "production" || process.env.EMBER_PREVIEW === "1");
  if (previewOpen) return response;

  // A redirect must carry any refreshed session cookies, or the next request reuses a spent token.
  const redirectTo = (path: string) => {
    const r = NextResponse.redirect(new URL(path, request.url));
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };

  if (!signedIn && !isPublicPath(pathname)) return redirectTo("/sign-in");
  if (signedIn && pathname === "/sign-in") return redirectTo("/");
  return response;
}

export const config = {
  matcher: [
    // Everything except static files, images and the robots file.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
