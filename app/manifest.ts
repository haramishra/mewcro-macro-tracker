import type { MetadataRoute } from "next";

/** Lets Chrome install the site as an app. proxy.ts must leave this route public. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "mewcro",
    short_name: "mewcro",
    description: "Track your calorie deficit and macros",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f4f2f1",
    theme_color: "#f4f2f1",
    categories: ["health", "food"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
