import "server-only";
import { serverEnv } from "@/lib/env";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Sends an invite email through Resend. Returns an error message, or null on success. */
export async function sendInviteEmail(opts: {
  to: string;
  link: string;
  inviterName: string | null;
}): Promise<string | null> {
  const { resendApiKey, emailFrom } = serverEnv();
  if (!resendApiKey) return "Email is not set up yet (RESEND_API_KEY is missing).";

  const who = opts.inviterName ? escapeHtml(opts.inviterName) : "Someone";
  const html = `
  <div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#151515">
    <h1 style="font-size:22px;margin:0 0 12px">You're invited to Ember</h1>
    <p style="font-size:15px;line-height:1.5">${who} invited you to Ember, a private place to track daily habits and goals.</p>
    <p style="margin:24px 0">
      <a href="${escapeHtml(opts.link)}" style="background:#e8502a;color:#1a0b06;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:12px;display:inline-block">Accept the invite</a>
    </p>
    <p style="font-size:13px;color:#5a5f6a;line-height:1.5">The link works once and expires in 7 days. If you weren't expecting this, you can ignore it.</p>
  </div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: emailFrom,
      to: [opts.to],
      subject: "You're invited to Ember",
      html,
      text: `${opts.inviterName ?? "Someone"} invited you to Ember. Accept here (works once, expires in 7 days): ${opts.link}`,
    }),
  });
  if (!res.ok) return `Email could not be sent (Resend said ${res.status}).`;
  return null;
}
