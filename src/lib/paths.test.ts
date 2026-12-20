import { describe, expect, it } from "vitest";
import { isPublicPath, safeNext } from "./paths";

describe("paths", () => {
  it("lets only sign-in, invite and auth pages through without a session", () => {
    expect(isPublicPath("/sign-in")).toBe(true);
    expect(isPublicPath("/privacy")).toBe(true);
    expect(isPublicPath("/sw.js")).toBe(true);
    expect(isPublicPath("/invite/abc")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/settings")).toBe(false);
    expect(isPublicPath("/sign-in-other")).toBe(false);
    // The Home Screen manifest is public (the phone fetches it without a session); nothing near it is.
    expect(isPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPublicPath("/manifest.webmanifest/x")).toBe(false);
  });

  it("never redirects off-site after sign-in", () => {
    expect(safeNext("/settings")).toBe("/settings");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
    // Browsers strip tabs and newlines, so these would become //evil.example.
    expect(safeNext("/\t/evil.example")).toBe("/");
    expect(safeNext("/\n/evil.example")).toBe("/");
  });
});
