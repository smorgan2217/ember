"use client";

import { useSyncExternalStore } from "react";
import { decideProposal, getChat, sendClaudeMessage, undoClaudeAction, type Chat } from "@/app/(app)/claude-actions";

/**
 * One chat for the whole page: the Today card and the edge menu's Claude panel share it, so a
 * reply sent from either shows in both. Claude needs a connection; nothing here is queued offline.
 */
type State = { chat: Chat | null; loading: boolean; sending: string | null; busy: string | null; error: string | null };

let state: State = { chat: null, loading: false, sending: null, busy: null, error: null };
const listeners = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const EMPTY: State = { chat: null, loading: false, sending: null, busy: null, error: null };

export function useClaude(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export const claude = {
  /** Loads the chat once (or again with force). */
  async load(force = false) {
    if (state.loading || (state.chat && !force)) return;
    set({ loading: true });
    try {
      set({ chat: await getChat(), loading: false });
    } catch {
      set({ loading: false, error: offline() ? "You're offline. Claude needs a connection." : "Claude couldn't load just now." });
    }
  },
  /** Sends a message; true if Claude answered (the typed text can be kept otherwise). */
  async send(text: string): Promise<boolean> {
    const t = text.trim();
    if (!t || state.sending) return false;
    if (offline()) {
      set({ error: "You're offline. Claude needs a connection." });
      return false;
    }
    set({ sending: t, error: null });
    try {
      const r = await sendClaudeMessage(t);
      set({ sending: null, chat: r.chat ?? state.chat, error: r.ok ? null : r.error });
      return r.ok;
    } catch {
      set({ sending: null, error: "That didn't send. Check your connection and try again." });
      return false;
    }
  },
  async undo(actionId: string) {
    if (state.busy) return;
    set({ busy: actionId, error: null });
    try {
      const r = await undoClaudeAction(actionId);
      set({ busy: null, ...(r.ok ? { chat: r.chat } : { error: r.error }) });
    } catch {
      set({ busy: null, error: "That didn't undo. Check your connection and try again." });
    }
  },
  async decide(id: string, accept: boolean) {
    if (state.busy) return;
    set({ busy: id, error: null });
    try {
      const r = await decideProposal(id, accept);
      set({ busy: null, ...(r.ok ? { chat: r.chat } : { error: r.error }) });
    } catch {
      set({ busy: null, error: "That didn't save. Check your connection and try again." });
    }
  },
  clearError: () => set({ error: null }),
};
