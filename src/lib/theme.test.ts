import { describe, expect, it } from "vitest";
import { parseTheme } from "./theme";

describe("theme", () => {
  it("accepts the three themes and falls back to Classic Dark", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("classic")).toBe("classic");
    expect(parseTheme(undefined)).toBe("classic");
    expect(parseTheme("<script>")).toBe("classic");
  });
});
