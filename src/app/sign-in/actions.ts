"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidEmail, normalizeEmail } from "@/lib/invites";
import { siteUrl } from "@/lib/env";
import { needsSecondFactor } from "@/lib/mfa";

export type SignInState = { step: "email" | "code"; email?: string; error?: string };

/**
 * Step 1: sends an email with a 6-digit code (and a link). Never creates an account.
 * The reply is the same whether or not the address has an account, so the page can't be used
 * to find out who is signed up. Errors are deliberately ignored, rate limits included, because
 * Supabase only rate-limits addresses that have an account.
 */
async function requestSignInCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!isValidEmail(email)) return { step: "email", error: "Enter a valid email address." };

  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  return { step: "code", email };
}

/** One entry point for the form, so the page always shows the step of the last reply. */
export async function signInStep(prev: SignInState, formData: FormData): Promise<SignInState> {
  return formData.get("intent") === "verify" ? verifySignInCode(prev, formData) : requestSignInCode(prev, formData);
}

/** Step 2: checks the 6-digit code from the email, then goes to the app (or the authenticator step). */
async function verifySignInCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const token = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (!isValidEmail(email)) return { step: "email", error: "Start again with your email." };
  if (token.length !== 6) return { step: "code", email, error: "Enter the 6-digit code from the email." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) {
    return { step: "code", email, error: "That code didn't work. Check it, or send a new one." };
  }
  redirect((await needsSecondFactor(supabase)) ? "/sign-in/authenticator" : "/");
}
