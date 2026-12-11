import type { MetadataRoute } from "next";

/** Makes the app installable: Add to Home screen on phones, Install on desktop Chrome and Edge. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Wallet",
    short_name: "My Wallet",
    description: "কথা বলেই হিসাব রাখুন",
    lang: "bn",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f7f6",
    theme_color: "#f4f7f6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon: straight to adding an entry.
    shortcuts: [
      { name: "খরচ যোগ", short_name: "খরচ", description: "নতুন খরচ লিখুন", url: "/?add=expense", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "আয় যোগ", short_name: "আয়", description: "নতুন আয় লিখুন", url: "/?add=income", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "বলে হিসাব", short_name: "ভয়েস", description: "কথা বলে হিসাব যোগ করুন", url: "/voice", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "AI চ্যাট", short_name: "চ্যাট", description: "লিখে হিসাব যোগ করুন", url: "/chat?write=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    // Share a bKash/Nagad/bank SMS (or any text) into the app: the AI chat reads it as entries.
    share_target: {
      action: "/chat",
      method: "GET",
      params: { title: "title", text: "text" },
    },
  };
}
