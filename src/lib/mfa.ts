import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * True when the person has an authenticator app turned on but this session hasn't passed
 * that step yet. Both facts come from Supabase's server (the token is checked there), never
 * from the factor list stored in the session cookie, which the visitor could edit.
 */
export async function needsSecondFactor(supabase: SupabaseClient): Promise<boolean> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return false;
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(session.access_token);
  if (error || !data) return true; // fail closed: send them to the authenticator step
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

/** The person's verified authenticator app, if any. */
export async function verifiedTotpFactor(supabase: SupabaseClient) {
  const { data } = await supabase.auth.mfa.listFactors();
  return data?.totp?.find((f) => f.status === "verified") ?? null;
}
