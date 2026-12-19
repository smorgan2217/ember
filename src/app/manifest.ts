import type { MetadataRoute } from "next";

/** Lets Ember be added to the iPhone Home Screen and open full screen, like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ember",
    short_name: "Ember",
    description: "Habits and goals, one day at a time.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0c",
    theme_color: "#0b0b0c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
