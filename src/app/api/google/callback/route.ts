import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { exchangeCode, googleConfig, revoke } from "@/lib/google/client";
import { refreshLife, saveConnection } from "@/lib/google/life";

const COOKIE = "ember-google-state";

/** Google sends the person back here after they allow (or refuse) calendar access. */
export async function GET(req: NextRequest) {
  const user = await requireUser();
  const site = siteUrl();
  const back = (result: string) => NextResponse.redirect(`${site}/settings?google=${result}#calendars`);
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  jar.delete({ name: COOKIE, path: "/api/google" });
  if (!googleConfig()) return back("not-set-up");

  const params = req.nextUrl.searchParams;
  if (params.get("error")) return back("cancelled");
  let saved: { state: string; verifier: string; uid: string };
  try {
    saved = JSON.parse(raw ?? "");
  } catch {
    return back("expired");
  }
  const state = params.get("state") ?? "";
  const same = state.length === saved.state?.length && timingSafeEqual(Buffer.from(state), Buffer.from(saved.state));
  // The sign-in must have been started by this same person, in this browser, in the last 10 minutes.
  if (!same || saved.uid !== user.id) return back("expired");
  const code = params.get("code");
  if (!code) return back("cancelled");

  try {
    const t = await exchangeCode(code, saved.verifier);
    if (!t.calendarAllowed || !t.refreshToken) {
      if (t.accessToken) await revoke(t.accessToken);
      return back("no-calendar");
    }
    await saveConnection(user.id, t.refreshToken, t.email);
    await refreshLife(user.id, { force: true }).catch(() => undefined); // makes the Life calendar; a failure shows in Settings
    return back("connected");
  } catch (e) {
    console.error("Google connect failed", e);
    return back("failed");
  }
}
