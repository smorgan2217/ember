"use server";

import { verifiedTotpFactor } from "@/lib/mfa";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import { MENU_SIDE_COOKIE, parseMenuSide } from "@/lib/menu-side";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendInviteEmail } from "@/lib/email";
import { siteUrl } from "@/lib/env";
import {
  cleanFirstName,
  hashToken,
  inviteExpiry,
  isValidEmail,
  newInviteToken,
  normalizeEmail,
} from "@/lib/invites";

export type FormState = { status: "idle" | "ok" | "error"; message?: string };

/** Creates a fresh invite for an address and emails it. Any earlier pending invite for it is cancelled. */
async function issueInvite(email: string, inviterName: string | null, invitedBy: string): Promise<FormState> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: existing } = await admin.from("profiles").select("user_id").eq("email", email).maybeSingle();
  if (existing) return { status: "error", message: `${email} already has an account.` };

  const token = newInviteToken();
  const { data: created, error } = await admin
    .from("invites")
    .insert({
      email,
      token_hash: hashToken(token),
      invited_by: invitedBy,
      expires_at: inviteExpiry().toISOString(),
    })
    .select("id")
    .single();
  if (error || !created) return { status: "error", message: "The invite couldn't be saved. Try again." };

  const mailError = await sendInviteEmail({ to: email, link: `${siteUrl()}/invite/${token}`, inviterName });
  if (mailError) {
    // The new link never went out, so cancel it and leave any earlier link working.
    await admin.from("invites").update({ revoked_at: nowIso }).eq("id", created.id);
    return { status: "error", message: `${mailError} Any earlier invite link still works.` };
  }

  // Only now retire earlier pending links for this address.
  await admin
    .from("invites")
    .update({ revoked_at: nowIso })
    .eq("email", email)
    .neq("id", created.id)
    .is("accepted_at", null)
    .is("revoked_at", null);
  return { status: "ok", message: `Invite sent to ${email}.` };
}

export async function sendInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!isValidEmail(email)) return { status: "error", message: "Enter a valid email address." };
  const result = await issueInvite(email, me.firstName, me.id);
  revalidatePath("/settings");
  return result;
}

export async function resendInvite(formData: FormData): Promise<void> {
  const me = await requireAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!isValidEmail(email)) return;
  await issueInvite(email, me.firstName, me.id);
  revalidatePath("/settings");
}

export async function cancelInvite(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const admin = createAdminClient();
  await admin
    .from("invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .is("accepted_at", null);
  revalidatePath("/settings");
}

export async function updateFirstName(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const name = cleanFirstName(String(formData.get("first_name") ?? ""));
  if (!name) return { status: "error", message: "Enter a first name." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ first_name: name }).eq("user_id", me.id);
  if (error) return { status: "error", message: "Couldn't save. Try again." };
  revalidatePath("/", "layout");
  return { status: "ok", message: "Saved." };
}

/** Remembers the chosen theme on this device for a year. */
export async function setTheme(theme: string): Promise<void> {
  await requireUser();
  (await cookies()).set(THEME_COOKIE, parseTheme(theme), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false,
  });
  revalidatePath("/", "layout");
}

/** Remembers which side of the screen the edge menu sits on, on this device, for a year. */
export async function setMenuSide(side: string): Promise<void> {
  await requireUser();
  (await cookies()).set(MENU_SIDE_COOKIE, parseMenuSide(side), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false,
  });
  revalidatePath("/", "layout");
}

export type EnrollStart = { error?: string; factorId?: string; qr?: string; secret?: string };

/** Starts setting up an authenticator app: returns the QR code and the key to type in. */
export async function startAuthenticator(): Promise<EnrollStart> {
  await requireUser();
  const supabase = await createClient();
  if (await verifiedTotpFactor(supabase)) return { error: "An authenticator app is already on. Reload the page." };
  // Clear any half-finished setup first, so a fresh one can start.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator app ${Date.now().toString(36)}`, issuer: "Ember" });
  if (error || !data) return { error: "Couldn't start setup. Try again in a minute." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Finishes setup with the first code the app shows. Signs out every other device, as Supabase requires. */
export async function confirmAuthenticator(factorId: string, code: string): Promise<{ error?: string }> {
  await requireUser();
  const clean = code.replace(/\D/g, "");
  if (clean.length !== 6) return { error: "Enter the 6-digit code from the app." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
  if (error) return { error: "That code didn't work. Use the code showing now; they change every 30 seconds." };
  revalidatePath("/settings");
  return {};
}

/** Turns the authenticator off. Only possible from a session that passed the authenticator step. */
export async function turnOffAuthenticator(factorId: string): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) return { error: "Couldn't turn it off. Sign out and back in, then try again." };
  revalidatePath("/settings");
  return {};
}

/**
 * Removes an invited person's account and everything they logged (admin only). The database
 * removes their rows with the account. The admin can't remove their own account here, and must
 * type the person's email to confirm.
 */
export async function removeAccount(inviteId: string, typedEmail: string): Promise<{ ok: boolean; message: string }> {
  const me = await requireAdmin();
  const admin = createAdminClient();
  const { data: invite } = await admin.from("invites").select("id, email, accepted_user_id").eq("id", inviteId).not("accepted_at", "is", null).maybeSingle();
  if (!invite?.accepted_user_id) return { ok: false, message: "That account wasn't found." };
  if (normalizeEmail(typedEmail) !== invite.email) return { ok: false, message: "The email doesn't match." };
  if (invite.accepted_user_id === me.id) return { ok: false, message: "You can't remove your own account here." };

  const { error } = await admin.auth.admin.deleteUser(invite.accepted_user_id);
  if (error) return { ok: false, message: "Couldn't remove the account. Try again." };
  await admin.from("invites").update({ revoked_at: new Date().toISOString() }).eq("email", invite.email).is("revoked_at", null);
  revalidatePath("/settings");
  return { ok: true, message: "Removed." };
}
