import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { isPrivateAddress } from "./ip";
import { normalizeFeedUrl } from "./safe-fetch";

describe("fetching feeds safely", () => {
  it("turns webcal links into web links and refuses other kinds", () => {
    expect(normalizeFeedUrl("webcal://example.com/a.ics").toString()).toBe("https://example.com/a.ics");
    expect(normalizeFeedUrl("webcals://example.com/a.ics").toString()).toBe("https://example.com/a.ics");
    expect(() => normalizeFeedUrl("file:///etc/passwd")).toThrow();
    expect(() => normalizeFeedUrl("https://me:pw@example.com/a.ics")).toThrow();
    expect(() => normalizeFeedUrl("not a link")).toThrow();
  });
  it("never fetches this server, private networks or cloud metadata addresses, in any written form", () => {
    const blocked = [
      "127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.5", "169.254.169.254", "100.64.0.1", "0.0.0.0",
      "::", "::1", "fd00::1", "fe80::1", "ff02::1",
      "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "::7f00:1", "0:0:0:0:0:ffff:7f00:0001",
      "64:ff9b::a9fe:a9fe", "64:ff9b::127.0.0.1", "2002:a9fe:a9fe::", "2002:7f00:1::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2",
      "not an address",
    ];
    for (const ip of blocked) expect(isPrivateAddress(ip), ip).toBe(true);
    // The URL parser's own rewriting of a bracketed address is caught too.
    expect(isPrivateAddress(new URL("https://[::ffff:127.0.0.1]/").hostname.replace(/^\[|\]$/g, ""))).toBe(true);
    for (const ip of ["8.8.8.8", "140.82.112.3", "2606:4700::6810:84e5", "2002:0808:0808::1", "64:ff9b::808:808"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});
