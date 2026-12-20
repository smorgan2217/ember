import { ClearOfflineCopy } from "@/components/app-shell/offline-copy";
import { SignInForm } from "./sign-in-form";
import { EmberMark } from "@/components/ember-mark";

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { error } = await searchParams;
  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <ClearOfflineCopy />
      <div className="card w-full max-w-sm p-7 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <EmberMark />
          <div>
            <h1 className="text-xl font-bold">Ember</h1>
            <p className="text-sm text-sub">Sign in with a code from your email.</p>
          </div>
        </div>
        {error === "link" && (
          <p role="alert" className="text-sm text-danger">
            That link has expired or was already used. Ask for a new code below.
          </p>
        )}
        <SignInForm />
        <p className="text-xs text-sub leading-relaxed">
          Ember is invite only. If you don&apos;t have an account, ask the person who told you about it for an
          invite.
        </p>
      </div>
    </main>
  );
}
