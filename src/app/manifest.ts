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
    // Chrome paints an installed app's bottom navigation bar (the phone's back/home buttons) from
    // these, and reads only one colour for light and dark alike. Light ones left that bar white
    // under the dark app; an installed app with black ones has a black bar on the same phone. So:
    // the colour of the app's bottom bar in dark mode, where the two then read as one. In light mode
    // a dark button bar under the app is what many Android apps have. The splash screen shows it too,
    // and the app's own opening screen continues in the same colour (SPLASH).
    // The status bar is unaffected: each screen sets it through <meta name="theme-color">.
    background_color: SPLASH,
    theme_color: SPLASH,
    // The same for a phone in dark mode. Not in the manifest standard (nor in Next's type, hence the
    // spread), and Chrome doesn't read them yet (chrome://webapks shows "Dark theme color" empty).
    // When it does, the two above can go back to light (#f4f7f6) and each mode gets its own.
    ...({ dark_theme_color: SPLASH, dark_background_color: SPLASH } as object),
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
