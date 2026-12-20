// Pages anyone may open without signing in.
// Exact pages, and prefixes (ending in "/") whose sub-pages are public.
const PUBLIC_EXACT = ["/sign-in", "/manifest.webmanifest", "/privacy", "/sw.js"];
const PUBLIC_PREFIXES = ["/invite/", "/auth/"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

/** Only allow redirects back into Ember itself, never to another site. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  // Browsers strip tabs and newlines and treat backslashes as slashes, which can turn
  // "/\t/evil.com" into another site. Refuse any of them.
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return "/";
  return next;
}
