import { describe, expect, it } from "vitest";
import { isValidTap } from "@/lib/day-data/taps";
import { tapId } from "./tap-id";

describe("tap IDs for Claude's taps", () => {
  it("are the same for the same action and position, and different otherwise", () => {
    expect(tapId("undo:a", 0)).toBe(tapId("undo:a", 0));
    expect(tapId("undo:a", 0)).not.toBe(tapId("undo:a", 1));
    expect(tapId("undo:a", 0)).not.toBe(tapId("undo:b", 0));
  });
  it("are accepted as tap IDs", () => {
    expect(isValidTap({ id: tapId("s", 3), day: "2027-01-15", at: Date.now(), kind: "water", delta: 1 } as never)).toBe(true);
  });
});
