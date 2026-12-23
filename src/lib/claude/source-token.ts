import "server-only";

/**
 * Proof that a tap really comes from one of Ember's Claudes. A symbol can't be sent from the
 * browser to a server action, so only server code that imports this can label an entry as
 * Claude's; everything sent from the browser is saved as the app's.
 */
export const CLAUDE_SOURCE = Symbol("ember-claude-source");
export type ClaudeBy = { source: "claude_dashboard" | "claude_app" | "duet"; token: typeof CLAUDE_SOURCE };
