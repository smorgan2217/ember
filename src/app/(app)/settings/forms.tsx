"use client";

import { useActionState, useState } from "react";
import { sendInvite, updateFirstName, type FormState } from "./actions";

const idle: FormState = { status: "idle" };

function Feedback({ state }: { state: FormState }) {
  if (state.status === "idle" || !state.message) return null;
  return (
    <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-danger" : "text-ok"}`}>
      {state.message}
    </p>
  );
}

/** Name row that expands in place to edit. */
export function FirstNameRow({ current }: { current: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const next = await updateFirstName(prev, fd);
    if (next.status === "ok") setOpen(false);
    return next;
  }, idle);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <div>
          <div className="text-sm text-sub">First name</div>
          <div className="text-[15px] font-semibold">{current ?? "Not set"}</div>
        </div>
        {!open && (
          <button type="button" className="btn-quiet" onClick={() => setOpen(true)} aria-expanded={open}>
            Edit
          </button>
        )}
      </div>
      {open && (
        <form action={action} className="flex flex-col sm:flex-row gap-2">
          <label htmlFor="first_name" className="sr-only">
            First name
          </label>
          <input id="first_name" name="first_name" defaultValue={current ?? ""} maxLength={40} required className="field" autoFocus />
          <div className="flex gap-2">
            <button type="submit" className="btn-accent" disabled={pending}>
              Save
            </button>
            <button type="button" className="btn-quiet" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <Feedback state={state} />
    </div>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(sendInvite, idle);
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="invite_email" className="text-sm text-sub">
        Invite someone by email
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input id="invite_email" name="email" type="email" required className="field" placeholder="name@example.com" />
        <button type="submit" className="btn-accent shrink-0" disabled={pending}>
          {pending ? "Sending…" : "Send invite"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
