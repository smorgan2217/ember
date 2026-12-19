/** Which side of the screen the edge menu sits on. Stored per device in a cookie, like the theme. */
export type MenuSide = "right" | "left";
export const MENU_SIDE_COOKIE = "ember-menu-side";
export const DEFAULT_MENU_SIDE: MenuSide = "right";
export function parseMenuSide(value: string | undefined | null): MenuSide {
  return value === "left" ? "left" : DEFAULT_MENU_SIDE;
}
