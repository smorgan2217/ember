import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { needsSecondFactor } from "@/lib/mfa";

export type CurrentUser = {
  id: string;
  email: string;
  firstName: string | null;
  isAdmin: boolean;
};

/** The signed-in user and their profile, or null. Verified with Supabase, not just read from the cookie. */
const getSessionUserUnchecked = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, is_admin")
    .eq("user_id", data.user.id)
    .maybeSingle();

  return {
    id: data.user.id,
    email: data.user.email ?? "",
    firstName: profile?.first_name ?? null,
    isAdmin: profile?.is_admin ?? false,
  };
});

/** Whether the authenticator step is still owed, checked once per request (the frame and the page share it). */
const secondFactorOwed = cache(async (): Promise<boolean> => needsSecondFactor(await createClient()));

/** The signed-in user, having passed the authenticator step if they turned one on. */
export async function requireUser(): Promise<CurrentUser> {
  const [user, owed] = await Promise.all([getSessionUserUnchecked(), secondFactorOwed()]);
  if (!user) redirect("/sign-in");
  if (owed) redirect("/sign-in/authenticator");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/settings");
  return user;
}
