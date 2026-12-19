import { isIP } from "node:net";

/**
 * Is this IP address one that must never be fetched: this server, a private network, cloud
 * metadata, or an IPv6 form that carries such an IPv4 address inside it (mapped, compatible,
 * NAT64, 6to4, Teredo)? Anything that doesn't parse counts as private.
 */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return isPrivateV4(ip.split(".").map(Number));
  if (v === 6) {
    const h = expandV6(ip);
    if (!h) return true;
    const v4At = (i: number) => [h[i] >> 8, h[i] & 255, h[i + 1] >> 8, h[i + 1] & 255];
    const zeros = (from: number, to: number) => h.slice(from, to).every((x) => x === 0);
    if (zeros(0, 8)) return true; // ::
    if (zeros(0, 7) && h[7] === 1) return true; // ::1
    if (zeros(0, 5) && (h[5] === 0xffff || h[5] === 0)) return isPrivateV4(v4At(6)); // ::ffff:a.b.c.d and ::a.b.c.d
    if (h[0] === 0x64 && h[1] === 0xff9b) return isPrivateV4(v4At(6)); // NAT64
    if (h[0] === 0x2002) return isPrivateV4(v4At(1)); // 6to4
    if (h[0] === 0x2001 && h[1] === 0) return true; // Teredo
    if ((h[0] & 0xfe00) === 0xfc00) return true; // unique local
    if ((h[0] & 0xffc0) === 0xfe80) return true; // link local
    if ((h[0] & 0xff00) === 0xff00) return true; // multicast
    if (h[0] === 0x100 && zeros(1, 4)) return true; // discard
    return false;
  }
  return true;
}

function isPrivateV4([a, b]: number[]): boolean {
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

/** "::ffff:7f00:1" → eight 16-bit numbers. A dotted IPv4 tail is allowed. */
function expandV6(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const dotted = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const p = dotted[1].split(".").map(Number);
    if (p.some((n) => n > 255)) return null;
    s = s.slice(0, -dotted[1].length) + `${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const parts = [...left, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...right];
  const nums = parts.map((x) => (/^[0-9a-f]{1,4}$/.test(x) ? parseInt(x, 16) : NaN));
  return nums.length === 8 && nums.every((n) => !Number.isNaN(n)) ? nums : null;
}
