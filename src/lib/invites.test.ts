import { describe, expect, it } from "vitest";
import {
  cleanFirstName,
  hashToken,
  inviteExpiry,
  inviteStatus,
  isValidEmail,
  newInviteToken,
  normalizeEmail,
} from "./invites";

describe("invites", () => {
  it("normalizes and validates email", () => {
    expect(normalizeEmail("  Name@Example.COM ")).toBe("name@example.com");
    expect(isValidEmail("name@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });

  it("makes unguessable tokens and stores only a hash", () => {
    const a = newInviteToken();
    const b = newInviteToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(a);
  });

  it("expires 7 days after sending", () => {
    const now = new Date("2027-01-01T12:00:00Z");
    expect(inviteExpiry(now).toISOString()).toBe("2027-01-08T12:00:00.000Z");
  });

  it("reports status, with cancelled and used winning over expiry", () => {
    const now = new Date("2027-01-05T00:00:00Z");
    const base = { expires_at: "2027-01-08T00:00:00Z", accepted_at: null, revoked_at: null };
    expect(inviteStatus(base, now)).toBe("pending");
    expect(inviteStatus({ ...base, expires_at: "2027-01-04T00:00:00Z" }, now)).toBe("expired");
    expect(inviteStatus({ ...base, accepted_at: "2027-01-02T00:00:00Z" }, now)).toBe("accepted");
    expect(inviteStatus({ ...base, revoked_at: "2027-01-02T00:00:00Z" }, now)).toBe("revoked");
  });

  it("cleans first names", () => {
    expect(cleanFirstName("  Sam   Lee ")).toBe("Sam Lee");
    expect(cleanFirstName("   ")).toBeNull();
    expect(cleanFirstName("x".repeat(60))?.length).toBe(40);
  });
});
