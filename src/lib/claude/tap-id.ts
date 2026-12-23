import { createHash } from "node:crypto";

/** A fixed tap ID for a seed and position, so sending the same tap again changes nothing. */
export function tapId(seed: string, i: number): string {
  const h = createHash("sha256").update(`${seed}:${i}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
