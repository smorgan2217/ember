"use client";

import { useActionState } from "react";
import { requestSignInLink, type SignInState } from "./actions";

const initial: SignInState = { status: "idle" };

export function SignInForm() {
  const [state, action, pending] = useActionState(requestSignInLink, initial);

  if (state.status === "sent") {
    return (
      <div role="status" className="flex flex-col gap-2">
        <p className="text-[15px] font-semibold">Check your email.</p>
        <p className="text-sm text-sub leading-relaxed">
          If that address has an Ember account, a sign-in link is on its way. It works once.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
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
      />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-accent mt-1">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
