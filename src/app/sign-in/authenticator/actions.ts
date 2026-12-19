"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { verifiedTotpFactor } from "@/lib/mfa";

export type MfaState = { error?: string };

/** Checks the 6-digit code from the person's authenticator app and finishes signing in. */
export async function verifyAuthenticatorCode(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Enter the 6-digit code from your authenticator app." };

  const supabase = await createClient();
  const factor = await verifiedTotpFactor(supabase);
  if (!factor) redirect("/");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: "That code didn't work. Codes change every 30 seconds; try the current one." };
  redirect("/");
}
