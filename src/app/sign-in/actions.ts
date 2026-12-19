"use server";

import { createClient } from "@/lib/supabase/server";
import { isValidEmail, normalizeEmail } from "@/lib/invites";
import { siteUrl } from "@/lib/env";

export type SignInState = { status: "idle" | "sent" | "error"; message?: string };

/**
 * Sends a sign-in link. Never creates an account: only people who accepted an invite exist.
 * The reply is the same whether or not the address has an account, so the page can't be used
 * to find out who is signed up.
 */
export async function requestSignInLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!isValidEmail(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const supabase = await createClient();
  // Errors are deliberately ignored, rate limits included: Supabase only rate-limits addresses
  // that have an account, so reporting it would reveal who is signed up.
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  return { status: "sent" };
}
