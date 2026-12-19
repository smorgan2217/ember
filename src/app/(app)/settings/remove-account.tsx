"use client";

import { useState, useTransition } from "react";
import { removeAccount } from "./actions";

/** "Remove account" on a joined invite. Expands in place and asks for the email to confirm. */
export function RemoveAccount({ inviteId, email }: { inviteId: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return message ? (
      <span role="status" className="text-sm text-sub">
        {message}
      </span>
    ) : (
      <button type="button" className="btn-quiet text-sm" onClick={() => setOpen(true)}>
        Remove account
      </button>
    );
  }
  return (
    <div className="basis-full flex flex-col gap-2 rounded-2xl border border-[var(--danger)]/40 p-3">
      <p className="text-sm">
        This deletes <b className="break-all">{email}</b>&apos;s account and everything they have logged. It can&apos;t be undone. Type their email to confirm.
      </p>
      <input value={typed} onChange={(e) => setTyped(e.target.value)} type="email" autoComplete="off" aria-label="Type their email to confirm" className="field text-sm!" placeholder={email} />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || typed.trim().toLowerCase() !== email}
          onClick={() =>
            start(async () => {
              const r = await removeAccount(inviteId, typed);
              setMessage(r.ok ? "Account removed." : r.message);
              if (r.ok) setOpen(false);
            })
          }
          className="min-h-11 px-4 rounded-xl font-semibold bg-[var(--danger)] text-[#1a0b06] disabled:opacity-40"
        >
          {pending ? "Removing…" : "Remove for good"}
        </button>
        <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>
          Keep
        </button>
      </div>
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}
