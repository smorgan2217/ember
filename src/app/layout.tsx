import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/inter";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";
import { THEME_COLOR, THEME_COOKIE, parseTheme } from "@/lib/theme";
import { NoZoom } from "@/components/no-zoom";

export const metadata: Metadata = {
  title: "Ember",
  description: "Habits and goals, one day at a time.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Ember", statusBarStyle: "black-translucent" },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  // No zooming: the app is laid out for the screen, like a native app (Seth, December 19, 2026).
  return { themeColor: THEME_COLOR[theme], width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // The theme is chosen per device in Settings > Appearance; Classic Dark is the default.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" data-theme={theme} className="h-full antialiased">
      <body className="min-h-full font-sans">
        <NoZoom />
        <div className="ember-glow" aria-hidden="true" />
        <div className="relative z-10 min-h-full">{children}</div>
      </body>
    </html>
  );
}
