import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, inviteStatus } from "@/lib/invites";
import { EmberMark } from "@/components/ember-mark";
import { AcceptForm } from "./accept-form";

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("invites")
    .select("email, expires_at, accepted_at, revoked_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();

  const status = invite ? inviteStatus(invite) : null;

  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <div className="card w-full max-w-sm p-7 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <EmberMark />
          <div>
            <h1 className="text-xl font-bold">Join Ember</h1>
            <p className="text-sm text-sub">A private place for daily habits and goals.</p>
          </div>
        </div>
        {status === "pending" && invite ? (
          <AcceptForm token={token} email={invite.email} />
        ) : (
          <div className="flex flex-col gap-3">
            <p role="alert" className="text-sm leading-relaxed">
              {status === "accepted"
                ? "This invite was already used."
                : status === "expired"
                  ? "This invite has expired. Ask for a new one."
                  : "This invite link isn't valid. Ask for a new one."}
            </p>
            <a href="/sign-in" className="btn-quiet inline-flex items-center justify-center">
              Go to sign-in
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
