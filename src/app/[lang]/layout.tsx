import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Hind_Siliguri, Plus_Jakarta_Sans } from "next/font/google";
import AppSplash from "@/components/AppSplash";
import { LangProvider } from "@/components/LangProvider";
import KeyboardHints from "@/components/KeyboardHints";
import TouchRipple from "@/components/TouchRipple";
import { LANGS } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { LOCK_SCRIPT } from "@/lib/app-lock";
import { THEME_SCRIPT } from "@/lib/theme";
import "../globals.css";

const hind = Hind_Siliguri({
  variable: "--font-hind",
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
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
  themeColor: "#f4f7f6",
  // The on-screen keyboard shrinks the page instead of covering it, so a text box at the bottom
  // (the AI chat's) sits right above the keyboard. Chrome on Android; Safari ignores it.
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return (
    // The theme and lock scripts may add classes ("dark", "locked") before React hydrates.
    <html lang={lang} className={`${hind.variable} ${jakarta.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + LOCK_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <AppSplash />
        <TouchRipple />
        <KeyboardHints />
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
