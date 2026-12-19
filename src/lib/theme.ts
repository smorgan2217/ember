/** The three Ember themes. Stored per device in a cookie, read on the server so pages never flash. */
export const THEMES = [
  { id: "classic", label: "Classic Dark", hint: "Black with warm accents" },
  { id: "dark", label: "Dark", hint: "Blue-black" },
  { id: "light", label: "Light", hint: "Warm white" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const THEME_COOKIE = "ember-theme";
export const DEFAULT_THEME: ThemeId = "classic";

export function parseTheme(value: string | undefined | null): ThemeId {
  return THEMES.some((t) => t.id === value) ? (value as ThemeId) : DEFAULT_THEME;
}

/** Browser chrome colour for each theme (iOS status bar, tab tint). */
export const THEME_COLOR: Record<ThemeId, string> = {
  classic: "#0b0b0c",
  dark: "#0a1120",
  light: "#f4f2ef",
};
