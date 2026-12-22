import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Hind_Siliguri, Plus_Jakarta_Sans } from "next/font/google";
import AppSplash from "@/components/AppSplash";
import { LangProvider } from "@/components/LangProvider";
import KeyboardHints from "@/components/KeyboardHints";
import StatusBarColor from "@/components/StatusBarColor";
import TouchRipple from "@/components/TouchRipple";
import Vitals from "@/components/Vitals";
import { LANGS } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { LOCK_SCRIPT } from "@/lib/app-lock";
import { THEME_SCRIPT } from "@/lib/theme";
import { BARS } from "@/lib/status-bar";
import "../globals.css";

// Only the weights the screens use (font-medium is rare, and shows as regular): each weight is
// a file the phone downloads before the text looks right.
const hind = Hind_Siliguri({
  variable: "--font-hind",
  subsets: ["bengali", "latin"],
  weight: ["400", "600", "700"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

// Every page is built once per language; the proxy picks one by the user's cookie.
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: "My Wallet",
    description: lang === "en" ? "Keep your accounts just by talking" : "কথা বলেই হিসাব রাখুন",
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Most screens open with the header at the top; THEME_SCRIPT and StatusBarColor set the rest.
  // Two tags, one per phone mode, as installed apps whose navigation bar follows the phone's
  // light or dark mode have them. The scripts give both the same colour: the app's own theme may
  // differ from the phone's, and the status bar follows the app.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BARS.header[0] },
    { media: "(prefers-color-scheme: dark)", color: BARS.header[1] },
  ],
  // The on-screen keyboard shrinks the page instead of covering it, so a text box at the bottom
  // (the AI chat's) sits right above the keyboard. Chrome on Android; Safari ignores it.
  interactiveWidget: "resizes-content",
  // Edge to edge: the app is drawn under the phone's navigation bar (Chrome 135+ on Android), so
  // that strip shows the app's own colours rather than the phone's light or dark theme. Whatever
  // sits at an edge keeps clear of it with env(safe-area-inset-*): the bottom nav, sheets, the
  // header (globals.css: .sheet-end).
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return (
    // The theme and lock scripts may add classes ("dark", "locked") before React hydrates.
    <html lang={lang} className={`${hind.variable} ${jakarta.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* The ";" matters: without it the two run together as one call, the browser throws after
            the theme part, and the lock part never runs, so a freshly opened app asked for no PIN. */}
        <script dangerouslySetInnerHTML={{ __html: `${THEME_SCRIPT};${LOCK_SCRIPT}` }} />
      </head>
      <body className="min-h-full">
        <AppSplash />
        <TouchRipple />
        <KeyboardHints />
        <StatusBarColor />
        <LangProvider lang={lang}>{children}</LangProvider>
        <Vitals />
      </body>
    </html>
  );
}
