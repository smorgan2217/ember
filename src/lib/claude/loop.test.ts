import { describe, expect, it } from "vitest";
import { converse, toTurns, type ApiMessage, type ApiReply } from "./loop";

const usage = { input_tokens: 100, output_tokens: 20 };
const say = (text: string): ApiReply => ({ content: [{ type: "text", text }], stop: "end_turn", usage });
const use = (name: string, input: object, text = ""): ApiReply => ({
  content: [...(text ? [{ type: "text" as const, text }] : []), { type: "tool_use", id: `tu_${name}`, name, input: input as Record<string, unknown> }],
  stop: "tool_use",
  usage,
});

describe("turns for the API", () => {
  it("starts with the person and merges two in a row", () => {
    expect(
      toTurns([
        { role: "assistant", content: "hi" },
        { role: "user", content: "a" },
        { role: "user", content: "b" },
        { role: "assistant", content: "c" },
      ]),
    ).toEqual([
      { role: "user", content: "a\n\nb" },
      { role: "assistant", content: "c" },
    ]);
  });
});

describe("the tool loop", () => {
  it("runs a tool, sends its result back, and keeps the receipt", async () => {
    const replies = [use("log_habit", { kind: "water", glasses: 2 }), say("Logged both.")];
    const sent: ApiMessage[][] = [];
    const ran: string[] = [];
    const r = await converse(
      [{ role: "user", content: "had 2 glasses" }],
      async (m) => {
        sent.push(structuredClone(m));
        return replies.shift()!;
      },
      async (name) => {
        ran.push(name);
        return { result: { ok: true }, receipt: { action_id: "a1", text: "Logged 2 glasses", undoable: true } };
      },
    );
    expect(ran).toEqual(["log_habit"]);
    expect(r).toMatchObject({ reply: "Logged both.", receipts: [{ action_id: "a1" }], input: 200, output: 40, failed: false });
    const last = sent[1][sent[1].length - 1];
    expect(last.role).toBe("user");
    expect(last.content).toEqual([{ type: "tool_result", tool_use_id: "tu_log_habit", content: '{"ok":true}' }]);
  });
  it("stops after the round limit, with a reply", async () => {
    let calls = 0;
    const r = await converse(
      [{ role: "user", content: "loop" }],
      async () => (calls++, use("get_today", {})),
      async () => ({ result: {} }),
      3,
    );
    expect(calls).toBe(3);
    expect(r.reply).toMatch(/did what I could/);
  });
  it("a tool that throws becomes an error result, not a crash", async () => {
    const replies = [use("add_event", {}), say("Sorry, that didn't work.")];
    const r = await converse(
      [{ role: "user", content: "x" }],
      async () => replies.shift()!,
      async () => {
        throw new Error("boom");
      },
    );
    expect(r.reply).toBe("Sorry, that didn't work.");
    expect(r.failed).toBe(false);
  });
  it("a failed call keeps what was already done and the tokens used", async () => {
    let n = 0;
    const r = await converse(
      [{ role: "user", content: "x" }],
      async () => {
        if (n++ === 0) return use("log_habit", {});
        throw new Error("Anthropic 529");
      },
      async () => ({ result: {}, receipt: { action_id: "a2", text: "Logged", undoable: true } }),
    );
    expect(r).toMatchObject({ failed: true, reply: "", receipts: [{ action_id: "a2" }], input: 100 });
  });
});

describe("the cap during a reply", () => {
  it("saves usage each round and stops when the cap is reached", async () => {
    const rounds: number[] = [];
    const r = await converse(
      [{ role: "user", content: "x" }],
      async () => use("get_today", {}),
      async () => ({ result: {} }),
      6,
      async (i) => (rounds.push(i), rounds.length < 2),
    );
    expect(rounds).toEqual([100, 100]);
    expect(r.reply).toMatch(/limit/);
  });
});
