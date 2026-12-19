import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

/**
 * Supabase client with the secret key. Bypasses row-level security, so use it only
 * for admin work that has already checked who is asking (invites, account creation).
 * Never import this from a Client Component.
 */
export function createAdminClient() {
  const { url } = publicEnv();
  const { secretKey } = serverEnv();
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
