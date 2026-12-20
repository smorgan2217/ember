import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { siteUrl } from "@/lib/env";

/**
 * Talking to Google for the Life calendar. Ember asks only for "calendars this app created":
 * it makes one calendar called "Life" in the person's Google account and can't see anything else
 * there (not the Coparent calendar, not other calendars).
 */
export const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.app.created"];

export class GoogleAuthError extends Error {} // the sign-in was revoked or expired: connect again
export class GoogleError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export function googleConfig() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret || !process.env.TOKEN_ENCRYPTION_KEY) return null;
  return { id, secret, redirect: `${siteUrl()}/api/google/callback` };
}

export function newPkce() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

export function authUrl(state: string, challenge: string): string {
  const c = googleConfig();
  if (!c) throw new Error("Google isn't set up");
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: c.redirect,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent", // always returns a refresh token
    include_granted_scopes: "false",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return u.toString();
}

async function tokenRequest(body: Record<string, string>) {
  const c = googleConfig();
  if (!c) throw new Error("Google isn't set up");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, ...body }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok) {
    if (json.error === "invalid_grant") throw new GoogleAuthError("Google sign-in expired or was removed. Connect again in Settings.");
    throw new GoogleError(`Google sign-in failed (${json.error ?? res.status})`, res.status);
  }
  return json;
}

/** Swaps the one-time code from Google's sign-in page for tokens, and reads which account it was. */
export async function exchangeCode(code: string, verifier: string) {
  const c = googleConfig()!;
  const t = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: c.redirect });
  let email = "";
  try {
    // The ID token came straight from Google over a secure connection, so its contents can be read as is.
    email = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString("utf8")).email ?? "";
  } catch {
    /* the account name is only for display */
  }
  const granted = (t.scope ?? "").split(" ");
  return { refreshToken: t.refresh_token, accessToken: t.access_token, email, calendarAllowed: granted.includes(SCOPES[2]) };
}

export async function accessToken(refreshToken: string): Promise<string> {
  return (await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;
}

/** Tells Google to forget a sign-in. The token goes in the request body, not the address. */
export async function revoke(token: string): Promise<boolean> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok && res.status !== 400) console.error("Google revoke answered", res.status); // 400: already revoked
    return res.ok;
  } catch {
    return false;
  }
}

/** One call to Google Calendar. */
export async function gcal<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (res.status === 401) throw new GoogleAuthError("Google sign-in expired or was removed. Connect again in Settings.");
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new GoogleError(j.error?.message ?? `Google Calendar error ${res.status}`, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
