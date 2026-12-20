import { ClearOfflineCopy } from "@/components/app-shell/offline-copy";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { needsSecondFactor } from "@/lib/mfa";
import { EmberMark } from "@/components/ember-mark";
import { AuthenticatorForm } from "./form";

/** Second sign-in step, for people who turned on an authenticator app. */
export default async function AuthenticatorPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  if (!(await needsSecondFactor(supabase))) redirect("/");

  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <ClearOfflineCopy />
      <div className="card w-full max-w-sm p-7 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <EmberMark />
          <div>
            <h1 className="text-xl font-bold">One more step</h1>
            <p className="text-sm text-sub">Open your authenticator app for Ember&apos;s code.</p>
          </div>
        </div>
        <AuthenticatorForm />
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="text-sm text-sub underline underline-offset-4 min-h-11">
            Cancel and sign out
          </button>
        </form>
        <p className="text-xs text-sub leading-relaxed">
          Lost your authenticator? Ask the person who runs Ember to reset it for you.
        </p>
      </div>
    </main>
  );
}
