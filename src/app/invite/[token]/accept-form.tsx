"use client";

import { useActionState } from "react";
import { acceptInvite, type AcceptState } from "./actions";

const initial: AcceptState = { status: "idle" };

export function AcceptForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(acceptInvite, initial);

  if (state.status === "sent") {
    return (
      <div role="status" className="flex flex-col gap-2">
        <p className="text-[15px] font-semibold">You&apos;re in. Check your email.</p>
        <p className="text-sm text-sub leading-relaxed">
          We sent a sign-in link to {state.message}. Open it on this device to start using Ember.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <p className="text-sm text-sub">
        Joining as <span className="text-text font-semibold">{email}</span>
      </p>
      <label htmlFor="first_name" className="text-sm text-sub">
        Your first name
      </label>
      <input
        id="first_name"
        name="first_name"
        autoComplete="given-name"
        required
        maxLength={40}
        className="field"
      />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-accent mt-1">
        {pending ? "Setting up…" : "Join Ember"}
      </button>
    </form>
  );
}
