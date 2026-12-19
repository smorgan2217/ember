"use client";

import { useActionState } from "react";
import { verifyAuthenticatorCode, type MfaState } from "./actions";

export function AuthenticatorForm() {
  const [state, action, pending] = useActionState(verifyAuthenticatorCode, {} as MfaState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="code" className="text-sm text-sub">
        Code from your authenticator app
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
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-accent mt-1">
        {pending ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}
