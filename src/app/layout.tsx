import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ember",
  description: "Habits and goals, one day at a time.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Ember", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Theme choice arrives in Sprint 1.2; Classic Dark is the default.
  return (
    <html lang="en" data-theme="classic" className="h-full antialiased">
      <body className="min-h-full font-sans">
        <div className="ember-glow" aria-hidden="true" />
        <div className="relative z-10 min-h-full">{children}</div>
      </body>
    </html>
  );
}
