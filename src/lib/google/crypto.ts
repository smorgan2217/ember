import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Locks and unlocks the Google sign-in token stored in the database (AES-256-GCM). The key is
 * TOKEN_ENCRYPTION_KEY in Vercel's settings (32 random bytes, base64), so a copy of the database
 * alone can't be used to reach anyone's Google account.
 */
function key(raw = process.env.TOKEN_ENCRYPTION_KEY): Buffer {
  const k = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY is missing or isn't 32 bytes (base64)");
  return k;
}

/** "v1.<iv>.<tag>.<data>", all base64url. */
export function seal(plain: string, rawKey?: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(rawKey), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function unseal(sealed: string, rawKey?: string): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Not a sealed value");
  const d = createDecipheriv("aes-256-gcm", key(rawKey), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}
