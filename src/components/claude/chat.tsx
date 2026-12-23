"use client";

import { useEffect, useRef, useState } from "react";
import { useDay } from "@/components/today/day-state";
import { claude, useClaude } from "./chat-store";
import { OPEN_CLAUDE_EVENT } from "@/components/edge-menu/events";
import type { Chat, ChatMessage, Proposal } from "@/app/(app)/claude-actions";

/**
 * Claude (Sprint 4.2; Seth's pick, December 22: "as built today"): the full chat lives in the edge
 * menu's Claude panel on the phone and the computer; Today keeps a small card with the latest
 * message and one action button. Receipts carry Undo; suggestions are cards with Accept and Dismiss.
 */

const SAMPLE_CHAT: Chat = {
  ready: true,
  spend: { cents: 12, capCents: 1000 },
  quick: ["+1 water", "Log workout", "Plan tomorrow"],
  proposals: { p1: { id: "p1", kind: "experiment", payload: { title: "Pickup basketball", why: "play, not exercise", plan: "Tue and Thu" }, status: "open" } },
  messages: [
    { id: "m1", role: "assistant", content: "Morning. You're 2 of 3 workouts this week, and one person is due for a call today. What's first?", receipts: [], proposals: [], createdAt: "" },
    { id: "m2", role: "user", content: "Had 2 glasses of water already", receipts: [], proposals: [], createdAt: "" },
    { id: "m3", role: "assistant", content: "Nice start. I logged both.", receipts: [{ action_id: "a1", text: "Logged 2 glasses of water (4 of 8)", undoable: true }], proposals: [], createdAt: "" },
    { id: "m4", role: "assistant", content: "You rated the last two lifts 5 and 6. Want to try something else for 7 days?", receipts: [], proposals: ["p1"], createdAt: "" },
  ],
};

/** The chat for this page: the sample in the preview, else the shared one (loaded on first use). */
function useChat() {
  const { sample } = useDay();
  const s = useClaude();
  useEffect(() => {
    if (!sample) void claude.load();
  }, [sample]);
  return sample ? { ...s, chat: SAMPLE_CHAT, sample: true as const } : { ...s, sample: false as const };
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function proposalText(p: Proposal): { head: string; body: string } {
  const x = p.payload as Record<string, string | number | undefined>;
  if (p.kind === "experiment") return { head: "New workout idea", body: `${x.title}${x.why ? `. Why: “${x.why}”` : ""}${x.plan ? `. ${x.plan}` : ""}` };
  if (p.kind === "goal") return { head: `New ${x.period ?? "week"} goal`, body: `${x.title}${x.why ? `. Why: “${x.why}”` : ""}` };
  return { head: "Stay in touch", body: `${x.title}${x.how ? `, ${x.how}` : ""}, every ${x.every_days ?? 14} days` };
}

function ProposalCard({ p, sample }: { p: Proposal; sample: boolean }) {
  const { busy } = useClaude();
  const t = proposalText(p);
  if (p.status !== "open") {
    return <div className="self-start text-xs text-sub">{p.status === "accepted" ? `✓ Accepted: ${t.body}` : "Dismissed. Nothing changed."}</div>;
  }
  return (
    <div className="self-stretch rounded-[14px] p-3 flex flex-col gap-2 bg-accent-soft border border-accent-line">
      <span className="label text-accent">Suggestion · {t.head}</span>
      <span className="text-[13px] leading-snug">{t.body}</span>
      <div className="flex gap-2">
        <button type="button" disabled={sample || busy === p.id} onClick={() => claude.decide(p.id, true)} className="btn-accent min-h-9! px-3.5! text-[13px]!">
          Accept
        </button>
        <button type="button" disabled={sample || busy === p.id} onClick={() => claude.decide(p.id, false)} className="btn-quiet min-h-9! text-[13px]!">
          Dismiss
        </button>
      </div>
    </div>
  );
}

function Message({ m, chat, sample }: { m: ChatMessage; chat: Chat; sample: boolean }) {
  const { busy } = useClaude();
  const me = m.role === "user";
  return (
    <>
      <div
        className={`max-w-[88%] px-3 py-2.5 text-sm leading-snug whitespace-pre-wrap ${
          me ? "self-end rounded-[16px_16px_4px_16px] bg-[linear-gradient(135deg,#ff8a4d,#e8502a)] text-[#1a0b06]" : "self-start rounded-[16px_16px_16px_4px] bg-bubble"
        }`}
      >
        {m.content}
      </div>
      {m.receipts.map((r) => (
        <div key={r.action_id} className="self-start flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] border border-line text-xs max-w-[92%]">
          <span className={r.undone ? "line-through text-sub" : ""}>{r.text}</span>
          {r.undoable && !r.undone && (
            <button type="button" disabled={sample || busy === r.action_id} onClick={() => claude.undo(r.action_id)} className="font-semibold text-accent shrink-0">
              Undo
            </button>
          )}
          {r.undone && <span className="text-sub shrink-0">undone</span>}
        </div>
      ))}
      {m.proposals.map((id) => chat.proposals[id] && <ProposalCard key={id} p={chat.proposals[id]} sample={sample} />)}
    </>
  );
}

/** The chat inside the edge menu's Claude panel. */
export function ChatBody({ autoFocus }: { autoFocus?: boolean }) {
  const { chat, loading, sending, error, sample } = useChat();
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const count = (chat?.messages.length ?? 0) + (sending ? 1 : 0);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [count]);
  // Fresh each time the panel opens (another device may have added messages).
  useEffect(() => {
    if (!sample) void claude.load(true);
  }, [sample]);
  const send = async (t: string, typed = false) => {
    if (sample) return;
    if (typed) setText("");
    const ok = await claude.send(t);
    if (!ok && typed) setText((now) => now || t);
  };
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div ref={list} className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col gap-2.5" aria-live="polite">
        {!chat && loading && <p className="text-xs text-sub">Loading…</p>}
        {chat?.note && <p className="text-xs text-[var(--amber)]">{chat.note}</p>}
        {chat && !chat.ready && !chat.note && <p className="text-xs text-[var(--amber)]">Claude isn&apos;t set up yet: the Anthropic key is missing.</p>}
        {chat && chat.messages.length === 0 && !sending && (
          <p className="text-sm text-sub leading-relaxed">Ask me to log something (“had 2 glasses of water”), plan your day, or check how your week is going.</p>
        )}
        {chat?.messages.map((m) => <Message key={m.id} m={m} chat={chat} sample={sample} />)}
        {sending && (
          <>
            <div className="self-end max-w-[88%] px-3 py-2.5 text-sm rounded-[16px_16px_4px_16px] bg-[linear-gradient(135deg,#ff8a4d,#e8502a)] text-[#1a0b06] opacity-80">{sending}</div>
            <div className="self-start px-3 py-2.5 rounded-[16px_16px_16px_4px] bg-bubble text-sm text-sub" aria-label="Claude is answering">
              <span className="animate-pulse">…</span>
            </div>
          </>
        )}
      </div>
      {error && (
        <button type="button" onClick={claude.clearError} className="mx-4 mb-2 text-left text-xs text-danger">
          {error}
        </button>
      )}
      <div className="px-4 pb-2.5 flex flex-wrap gap-1.5">
        {(chat?.quick ?? []).map((q) => (
          <button key={q} type="button" disabled={Boolean(sending) || sample} onClick={() => void send(q)} className="min-h-8 px-3 inline-flex items-center rounded-full text-xs font-semibold border border-line">
            {q}
          </button>
        ))}
      </div>
      <form
        className="px-4 pb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text, true);
        }}
      >
        <label htmlFor="edge-claude-msg" className="sr-only">
          Message Claude
        </label>
        <input
          id="edge-claude-msg"
          autoFocus={autoFocus}
          value={text}
          maxLength={2000}
          disabled={sample}
          onChange={(e) => setText(e.target.value)}
          placeholder={sample ? "Preview: nothing is sent" : "Ask or log anything…"}
          className="field rounded-full! text-base! sm:text-sm! flex-1 min-w-0"
        />
        <button type="submit" disabled={sample || !text.trim() || Boolean(sending)} aria-label="Send" className="w-11 h-11 shrink-0 rounded-full bg-[linear-gradient(135deg,#ff8a4d,#e8502a)] text-[#1a0b06] disabled:opacity-50 flex items-center justify-center">
          ↑
        </button>
      </form>
      {chat && <p className="px-4 pb-3 text-[11px] text-sub">This month: {money(chat.spend.cents)} of {money(chat.spend.capCents)}</p>}
    </div>
  );
}

/** Opens the edge menu's Claude panel (and, with text, sends it). */
export function openClaude() {
  window.dispatchEvent(new Event(OPEN_CLAUDE_EVENT));
}

/**
 * The small Claude card on Today: the latest message from Claude and one button that fits it.
 * The button only opens the chat; nothing is sent from the card.
 */
export function claudeCardAction(chat: Chat | null): { label: string } {
  const last = [...(chat?.messages ?? [])].reverse().find((m) => m.role === "assistant");
  if (last?.proposals.some((id) => chat?.proposals[id]?.status === "open")) return { label: "See suggestion" };
  if (last && /\?\s*$/.test(last.content)) return { label: "Reply" };
  if (last?.receipts.some((r) => r.undoable && !r.undone)) return { label: "Review" };
  return { label: last ? "Open chat" : "Ask Claude" };
}

export function useClaudeCard() {
  const { chat, sending, sample } = useChat();
  const last = [...(chat?.messages ?? [])].reverse().find((m) => m.role === "assistant");
  return {
    text: sending ? "Thinking…" : (last?.content ?? "Ask me to log something, plan your day, or check how your week is going."),
    action: claudeCardAction(chat),
    sample,
    note: chat?.note,
  };
}
