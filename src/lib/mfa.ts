import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * True when the person has an authenticator app turned on but this session hasn't passed
 * that step yet. The database enforces the same rule, so this only decides where to send them.
 */
export async function needsSecondFactor(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

/** The person's verified authenticator app, if any. */
export async function verifiedTotpFactor(supabase: SupabaseClient) {
  const { data } = await supabase.auth.mfa.listFactors();
  return data?.totp?.find((f) => f.status === "verified") ?? null;
}
