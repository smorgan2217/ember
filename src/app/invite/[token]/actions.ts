"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cleanFirstName, hashToken } from "@/lib/invites";
import { siteUrl } from "@/lib/env";

export type AcceptState = { status: "idle" | "sent" | "error"; message?: string };

/**
 * Accepts an invite: claims it (once), creates the account, then emails a sign-in link.
 * Claiming happens in a single conditional update so a link can never be used twice.
 */
export async function acceptInvite(_prev: AcceptState, formData: FormData): Promise<AcceptState> {
  const token = String(formData.get("token") ?? "");
  const firstName = cleanFirstName(String(formData.get("first_name") ?? ""));
  if (!token) return { status: "error", message: "This invite link is incomplete." };
  if (!firstName) return { status: "error", message: "Enter your first name." };

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: claimed, error: claimError } = await admin
    .from("invites")
    .update({ accepted_at: nowIso })
    .eq("token_hash", hashToken(token))
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", nowIso)
    .select("id, email")
    .maybeSingle();

  if (claimError || !claimed) {
    return { status: "error", message: "This invite has expired, was already used, or was cancelled." };
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: claimed.email,
    email_confirm: true,
    user_metadata: { first_name: firstName },
  });

  let userId = created?.user?.id ?? null;
  if (createError) {
    // The address already has an account (for example, invited twice). Use that account.
    const { data: existing } = await admin
      .from("profiles")
      .select("user_id")
      .eq("email", claimed.email)
      .maybeSingle();
    userId = existing?.user_id ?? null;
    if (!userId) {
      await admin.from("invites").update({ accepted_at: null }).eq("id", claimed.id);
      return { status: "error", message: "The account couldn't be created. Ask for a new invite." };
    }
  }

  await admin.from("profiles").update({ first_name: firstName }).eq("user_id", userId);
  await admin.from("invites").update({ accepted_user_id: userId }).eq("id", claimed.id);

  const supabase = await createClient();
  const { error: linkError } = await supabase.auth.signInWithOtp({
    email: claimed.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  if (linkError) {
    return {
      status: "error",
      message: "Your account is ready, but the sign-in email didn't go out. Use Go to sign-in to request one.",
    };
  }

  return { status: "sent", message: claimed.email };
}
