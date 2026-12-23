/**
 * Claude's tool loop, kept apart from the network and the database so it can be tested:
 * ask, run the tools it asks for, send the results back, until it answers or the rounds run out.
 */
export type ApiBlock = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export type ApiMessage = { role: "user" | "assistant"; content: string | unknown[] };
export type ApiReply = { content: ApiBlock[]; stop: string; usage: { input_tokens: number; output_tokens: number } };
export type Outcome = { result: unknown; receipt?: { action_id: string; text: string; undoable: boolean }; proposal?: string };

export const MAX_ROUNDS = 6;

/** Merges the stored chat into turns that alternate, starting with the person (the API needs that). */
export function toTurns(past: { role: "user" | "assistant"; content: string }[]): ApiMessage[] {
  const list = [...past];
  while (list.length && list[0].role !== "user") list.shift();
  const convo: ApiMessage[] = [];
  for (const m of list) {
    const last = convo[convo.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`;
    else convo.push({ ...m });
  }
  return convo;
}

export async function converse(
  convo: ApiMessage[],
  call: (messages: ApiMessage[]) => Promise<ApiReply>,
  run: (name: string, input: Record<string, unknown>) => Promise<Outcome>,
  maxRounds = MAX_ROUNDS,
  /** Called after each reply with that round's tokens; false stops the loop (the cap was reached). */
  onRound?: (input: number, output: number) => Promise<boolean>,
) {
  const receipts: NonNullable<Outcome["receipt"]>[] = [];
  const proposals: string[] = [];
  let input = 0;
  let output = 0;
  let reply = "";
  let failed = false;
  try {
    for (let round = 0; round < maxRounds; round++) {
      const r = await call(convo);
      const inTok = r.usage?.input_tokens ?? 0;
      const outTok = r.usage?.output_tokens ?? 0;
      input += inTok;
      output += outTok;
      const more = onRound ? await onRound(inTok, outTok).catch(() => true) : true;
      const texts = r.content.filter((b): b is Extract<ApiBlock, { type: "text" }> => b.type === "text").map((b) => b.text);
      const uses = r.content.filter((b): b is Extract<ApiBlock, { type: "tool_use" }> => b.type === "tool_use");
      if (r.stop !== "tool_use" || !uses.length) {
        reply = texts.join("\n").trim();
        break;
      }
      convo.push({ role: "assistant", content: r.content });
      const results: unknown[] = [];
      for (const u of uses) {
        let out: Outcome;
        try {
          out = await run(u.name, u.input ?? {});
        } catch {
          out = { result: { error: "That tool failed. Nothing was changed by it." } };
        }
        if (out.receipt) receipts.push(out.receipt);
        if (out.proposal) proposals.push(out.proposal);
        results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out.result ?? null).slice(0, 20_000) });
      }
      convo.push({ role: "user", content: results });
      if (!more) {
        reply = texts.join("\n").trim() || "That's this month's Claude limit reached, so I stopped there.";
        break;
      }
      if (round === maxRounds - 1) reply = texts.join("\n").trim() || "I did what I could there. Anything else?";
    }
  } catch {
    failed = true;
  }
  return { reply, receipts, proposals, input, output, failed };
}
