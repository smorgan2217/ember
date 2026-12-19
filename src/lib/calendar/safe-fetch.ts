import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { isIP } from "node:net";
import { Agent, fetch } from "undici";
import { isPrivateAddress } from "./ip";

export { isPrivateAddress };

/**
 * Fetches a calendar feed from a link someone typed, carefully: only web links; never an address
 * inside a private network or this server (the check happens on the very address the connection
 * uses, so a name can't pass the check and then point somewhere else); each redirect checked;
 * at most 5 MB; 12 seconds for the whole thing.
 */
export const MAX_FEED_BYTES = 5 * 1024 * 1024;
const DEADLINE_MS = 12_000;

export class FeedError extends Error {}

/** webcal:// links are ordinary web links with a different name. */
export function normalizeFeedUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim().replace(/^webcals?:\/\//i, "https://"));
  } catch {
    throw new FeedError("That isn't a calendar link.");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new FeedError("Calendar links start with https:// or webcal://.");
  if (u.username || u.password) throw new FeedError("Calendar links can't include a user name or password.");
  return u;
}

const BLOCKED = "That calendar link points somewhere Ember can't reach.";

/** Name lookup for the connection itself: refuses if any address for the name is private. */
function guardedLookup(hostname: string, options: { all?: boolean }, cb: (err: NodeJS.ErrnoException | null, address?: string | LookupAddress[], family?: number) => void) {
  dnsLookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) return cb(Object.assign(new Error(BLOCKED), { code: "EBLOCKED" }));
    if (options?.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

const agent = new Agent({ connect: { lookup: guardedLookup as never, timeout: 6_000 }, maxRedirections: 0 } as ConstructorParameters<typeof Agent>[0]);

function checkHost(u: URL) {
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal)$/i.test(host)) throw new FeedError(BLOCKED);
  if (isIP(host) && isPrivateAddress(host)) throw new FeedError(BLOCKED); // literal addresses skip the lookup
}

export async function fetchFeedText(raw: string): Promise<string> {
  let url = normalizeFeedUrl(raw);
  const signal = AbortSignal.timeout(DEADLINE_MS);
  try {
    for (let hop = 0; hop < 4; hop++) {
      checkHost(url);
      let res: Awaited<ReturnType<typeof fetch>>;
      try {
        res = await fetch(url, {
          dispatcher: agent,
          redirect: "manual",
          signal,
          headers: { accept: "text/calendar, text/plain;q=0.9, */*;q=0.5", "user-agent": "Ember calendar (ember.idlefalse.com)" },
        });
      } catch (e) {
        const cause = (e as { cause?: { code?: string } })?.cause;
        if (cause?.code === "EBLOCKED") throw new FeedError(BLOCKED);
        if (cause?.code === "ENOTFOUND") throw new FeedError("Couldn't find that calendar's website.");
        throw new FeedError("The calendar didn't answer. Check the link, or try again later.");
      }
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel().catch(() => undefined);
        url = normalizeFeedUrl(new URL(location, url).toString());
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new FeedError(res.status === 404 ? "That calendar link wasn't found." : `The calendar answered with an error (${res.status}).`);
      }
      const reader = res.body?.getReader();
      if (!reader) throw new FeedError("The calendar sent nothing.");
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_FEED_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new FeedError("That calendar is too large (over 5 MB).");
        }
        chunks.push(value);
      }
      const body = new TextDecoder().decode(Buffer.concat(chunks));
      if (!/BEGIN:VCALENDAR/i.test(body)) throw new FeedError("That link isn't a calendar feed.");
      return body;
    }
    throw new FeedError("The calendar link redirected too many times.");
  } catch (e) {
    if (e instanceof FeedError) throw e;
    throw new FeedError(signal.aborted ? "The calendar took too long to answer." : "The calendar didn't answer. Check the link, or try again later.");
  }
}
