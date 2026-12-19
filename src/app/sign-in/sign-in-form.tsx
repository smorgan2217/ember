"use client";

import { useActionState } from "react";
import { requestSignInCode, verifySignInCode, type SignInState } from "./actions";

const initial: SignInState = { step: "email" };

/** Two steps in one card: email, then the 6-digit code from that email. */
export function SignInForm() {
  const [sent, sendAction, sending] = useActionState(requestSignInCode, initial);
  const [checked, verifyAction, verifying] = useActionState(verifySignInCode, initial);

  const onCodeStep = sent.step === "code" && checked.step !== "email";
  const email = checked.email ?? sent.email ?? "";
  const error = onCodeStep ? checked.error : (sent.error ?? (checked.step === "email" ? checked.error : undefined));

  if (onCodeStep) {
    return (
      <form action={verifyAction} className="flex flex-col gap-3">
        <input type="hidden" name="email" value={email} />
        <p className="text-sm text-sub leading-relaxed">
          If <span className="text-text font-semibold break-all">{email}</span> has an Ember account, we sent it a
          6-digit code. Type it here, on this device.
        </p>
        <label htmlFor="code" className="text-sm text-sub">
          Code
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={7}
          required
          autoFocus
          className="field num text-center text-2xl! tracking-[0.4em]"
          placeholder="000000"
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={verifying} className="btn-accent mt-1">
          {verifying ? "Checking…" : "Sign in"}
        </button>
        <p className="text-xs text-sub leading-relaxed">
          The email also has a link. Opening it signs in whichever device you open it on.
        </p>
        <a href="/sign-in" className="text-sm text-sub underline underline-offset-4 self-start min-h-11 inline-flex items-center">
          Use a different email or send a new code
        </a>
      </form>
    );
  }

  return (
    <form action={sendAction} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm text-sub">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        className="field"
        placeholder="you@example.com"
        defaultValue={email}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className="btn-accent mt-1">
        {sending ? "Sending…" : "Email me a sign-in code"}
      </button>
    </form>
  );
}
