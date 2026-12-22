import type { MetadataRoute } from "next";
import { SPLASH } from "@/lib/status-bar";

/** Makes the app installable: Add to Home screen on phones, Install on desktop Chrome and Edge. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    // The app's identity on the phone. The same as Chrome worked out before ("/", from start_url),
    // so phones that installed it already keep it; written down so a new start_url never makes
    // it a second app.
    id: "/",
    name: "My Wallet",
    short_name: "My Wallet",
    description: "কথা বলেই হিসাব রাখুন",
    lang: "bn",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    categories: ["finance", "productivity"],
    // A shortcut, a share or a link opens in the app already running, as on Android, instead of
    // starting a second window of it.
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    // The splash screen's one colour, light and dark theme alike, and the app's own opening screen
    // continues in it (SPLASH). Light: under Android's splash the phone's button bar stays white in
    // light mode, so a dark colour here only put a dark screen over a white bar.
    // No theme_color: Chrome paints the installed app's button bar from it, one colour for both
    // themes (chrome://webapks; two <meta name="theme-color"> per phone mode changed nothing, 0.36.3),
    // so a light one left a white bar under the dark theme and a dark one a black bar under the light.
    // Without it the bar is left to the phone's own light or dark mode. The status bar is set per
    // screen through <meta name="theme-color"> (lib/status-bar). No dark_background_color: Chrome
    // reads none yet, and were it to, the splash would go from dark to the light opening screen.
    background_color: SPLASH,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Shown in the install sheet on Android, so people see the app before adding it. Made from demo
    // data (no one's real name or money): these files are public. 1080x2340, a phone at 540x1170.
    screenshots: [
      { src: "/screenshots/home.png", sizes: "1080x2340", type: "image/png", form_factor: "narrow", label: "মাসের আয়, খরচ আর ওয়ালেট এক জায়গায় · Your month, wallets and spending at a glance" },
      { src: "/screenshots/chat.png", sizes: "1080x2340", type: "image/png", form_factor: "narrow", label: "লিখে বা বলে হিসাব, AI সাজিয়ে দেয় · Type or speak, AI turns it into entries" },
      { src: "/screenshots/dashboard.png", sizes: "1080x2340", type: "image/png", form_factor: "narrow", label: "কোন খাতে কত খরচ · Where your money goes" },
    ],
    // Long-press the app icon: straight to adding an entry, each with its own sign (drawn by
    // scripts/make-icons.mjs). In both languages: the manifest is one
    // file for everyone, made before the app knows which language a user picked.
    shortcuts: [
      { name: "খরচ যোগ · Add expense", short_name: "খরচ · Expense", description: "নতুন খরচ লিখুন · Add an expense", url: "/?add=expense", icons: [{ src: "/icons/icon-shortcut-expense.png", sizes: "192x192" }] },
      { name: "আয় যোগ · Add income", short_name: "আয় · Income", description: "নতুন আয় লিখুন · Add income", url: "/?add=income", icons: [{ src: "/icons/icon-shortcut-income.png", sizes: "192x192" }] },
      { name: "বলে হিসাব · Voice", short_name: "ভয়েস · Voice", description: "কথা বলে হিসাব যোগ করুন · Add by voice", url: "/voice", icons: [{ src: "/icons/icon-shortcut-voice.png", sizes: "192x192" }] },
      { name: "AI চ্যাট · AI chat", short_name: "চ্যাট · Chat", description: "লিখে হিসাব যোগ করুন · Add by typing", url: "/chat?write=1", icons: [{ src: "/icons/icon-shortcut-chat.png", sizes: "192x192" }] },
    ],
    // Share a bKash/Nagad/bank SMS (or any text), or a receipt photo or payment screenshot, into
    // the app: the AI chat reads it as entries. Posted to /api/share, which the service worker
    // (public/sw.js) answers on the phone; the route handler there only catches what it missed.
    share_target: {
      action: "/api/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        files: [{ name: "photo", accept: ["image/jpeg", "image/png", "image/webp", "image/*"] }],
      },
    },
  };
}
