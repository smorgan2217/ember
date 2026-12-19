import { createHash, randomBytes } from "node:crypto";

/** How long an invite link works. From the spec: once, for 7 days. */
export const INVITE_DAYS = 7;

export type InviteRow = {
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
};

export type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidEmail(input: string): boolean {
  const email = normalizeEmail(input);
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** A new random token for the invite link. Only its hash is stored. */
export function newInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function inviteExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000);
}

export function inviteStatus(row: InviteRow, now: Date = new Date()): InviteStatus {
  if (row.revoked_at) return "revoked";
  if (row.accepted_at) return "accepted";
  if (new Date(row.expires_at).getTime() <= now.getTime()) return "expired";
  return "pending";
}

/** Trims and limits a first name; empty becomes null. */
export function cleanFirstName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, " ").slice(0, 40);
  return name.length ? name : null;
}
