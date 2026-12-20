import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { authUrl, googleConfig, newPkce } from "@/lib/google/client";

const GOOGLE_STATE_COOKIE = "ember-google-state";

/** Settings > Connect Google: sends the person to Google's sign-in page, remembering who asked. */
export async function GET() {
  const user = await requireUser();
  const site = siteUrl();
  if (!googleConfig()) return NextResponse.redirect(`${site}/settings?google=not-set-up#calendars`);
  const state = randomBytes(24).toString("base64url");
  const { verifier, challenge } = newPkce();
  (await cookies()).set(GOOGLE_STATE_COOKIE, JSON.stringify({ state, verifier, uid: user.id }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  return NextResponse.redirect(authUrl(state, challenge));
}
