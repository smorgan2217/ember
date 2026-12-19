"use client";

import { useState, useTransition } from "react";
import { confirmAuthenticator, startAuthenticator, turnOffAuthenticator, type EnrollStart } from "./actions";

/** Authenticator app row in Account: off/on, with setup expanding in place. */
export function AuthenticatorRow({ factorId }: { factorId: string | null }) {
  const [setup, setSetup] = useState<EnrollStart | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [pending, start] = useTransition();
  const on = Boolean(factorId);

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <div>
          <div className="text-sm text-sub">Authenticator app</div>
          <div className="text-[15px] font-semibold">{on ? "On" : "Off"}</div>
        </div>
        {!on && !setup && (
          <button
            type="button"
            className="btn-quiet"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await startAuthenticator();
                if (r.error) setError(r.error);
                else setSetup(r);
              })
            }
          >
            {pending ? "Starting…" : "Turn on"}
          </button>
        )}
        {on && !confirmOff && (
          <button type="button" className="btn-quiet" onClick={() => setConfirmOff(true)}>
            Turn off
          </button>
        )}
      </div>

      {on && !confirmOff && (
        <p className="text-xs text-sub leading-relaxed">After the email code, Ember also asks for a code from your authenticator app.</p>
      )}

      {on && confirmOff && (
        <div className="flex flex-col gap-2 rounded-2xl border border-line p-3">
          <p className="text-sm">Turn off the authenticator? Signing in will need only the email code.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-accent"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await turnOffAuthenticator(factorId!);
                  if (r.error) setError(r.error);
                  setConfirmOff(false);
                })
              }
            >
              Turn off
            </button>
            <button type="button" className="btn-quiet" onClick={() => setConfirmOff(false)}>
              Keep it on
            </button>
          </div>
        </div>
      )}

      {setup?.factorId && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
          <ol className="text-sm leading-relaxed list-decimal pl-5 flex flex-col gap-1">
            <li>Open an authenticator app (Apple Passwords, Google Authenticator, 1Password and others work).</li>
            <li>Scan this code, or type the key below.</li>
            <li>Enter the 6-digit code it shows.</li>
          </ol>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- Supabase returns the QR as an SVG data address */}
            <img src={setup.qr} alt="QR code to add Ember to your authenticator app" width={168} height={168} className="rounded-xl bg-white p-2" />
            <div className="min-w-0 flex flex-col gap-1">
              <span className="text-xs text-sub">Key</span>
              <code className="num text-sm break-all select-all">{setup.secret}</code>
            </div>
          </div>
          <label htmlFor="totp-code" className="text-sm text-sub">
            Code from the app
          </label>
          <div className="flex gap-2">
            <input
              id="totp-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              className="field num tracking-[0.3em]"
              placeholder="000000"
            />
            <button
              type="button"
              className="btn-accent shrink-0"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await confirmAuthenticator(setup.factorId!, code);
                  if (r.error) setError(r.error);
                  else {
                    setSetup(null);
                    setCode("");
                    setError(null);
                  }
                })
              }
            >
              Confirm
            </button>
          </div>
          <p className="text-xs text-sub">Turning this on signs you out on your other devices.</p>
          <button type="button" className="text-sm text-sub underline underline-offset-4 self-start min-h-11" onClick={() => setSetup(null)}>
            Cancel
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
