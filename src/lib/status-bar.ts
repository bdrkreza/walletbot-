/**
 * The colour of the phone's status bar (the strip with the clock), kept the same as what sits
 * right under it, so the app runs up to the top of the screen in one piece, as Android apps do.
 * Set through <meta name="theme-color">; first by THEME_SCRIPT before the page is drawn, then
 * by components/StatusBarColor as screens change, and by sheets and dialogs, which darken it
 * with their backdrop.
 *
 * The colours are what each top edge looks like once drawn: the header is white at 82% over
 * the app's background, so its colour is that mix, not plain white. Light, then dark.
 */
export const BARS = {
  /** The app's background: the AI chat, the new-password page. */
  shell: ["#f4f7f6", "#0c1311"],
  /** The header of the app's screens. */
  header: ["#fdfefd", "#121b18"],
  /** The header once the screen under it is scrolled (header[data-scrolled] in globals.css). */
  raised: ["#ebf4ef", "#18241f"],
  /** The voice screen's own background. */
  ai: ["#f4f6f3", "#111a17"],
  /** White pages: the printable report. */
  card: ["#ffffff", "#131c19"],
  /** Login's soft green; in the dark theme the app's background, as the screen (globals.css). */
  login: ["#e3f2ec", "#0c1311"],
} as const satisfies Record<string, readonly [string, string]>;

export type Bar = keyof typeof BARS;

/**
 * The installed app's opening screen, light theme or dark: Android's own splash, which takes the
 * manifest's one colour (app/manifest.ts), and the app's that follows it in the same place
 * (components/AppSplash, .app-splash in globals.css). The status bar wears it while that shows.
 * Light, the app's background: under Android's splash the phone's button bar stays white in light
 * mode whatever colour this is, so a dark one only put a dark screen over a white bar. In the dark
 * theme the splash fades into the dark app instead.
 */
export const SPLASH = "#f4f7f6";

/** Screens whose top is not the header. Every other screen has it. */
export const PATH_BARS: Record<string, Bar> = {
  "/chat": "shell",
  "/voice": "ai",
  "/login": "login",
  "/reset-password": "shell",
  "/report": "card",
};

export function barFor(pathname: string): Bar {
  // Addresses never show the language, but the first request of a visit may (/en/budget).
  const path = pathname.replace(/^\/(bn|en)(?=\/|$)/, "") || "/";
  return PATH_BARS[path] ?? "header";
}

/** Whether the screen under the header is scrolled away from its top (components/HeaderBar). */
let scrolled = false;

/** The header was raised or lowered: the bar follows it. */
export function setHeaderScrolled(on: boolean) {
  if (on === scrolled) return;
  scrolled = on;
  paintStatusBar();
}

/** Backdrops open now (newest last), each darkening the bar as it darkens the screen. */
const scrims: string[] = [];

/** One colour laid over another, as the screen would show it: worked out by the browser. */
function blend(base: string, over: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return base;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = over;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

/** Sets the bar for the screen showing now, the theme, and any open backdrop. */
export function paintStatusBar() {
  // One tag per phone mode (app/[lang]/layout.tsx); both get the app's colour.
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (!metas.length) return;
  const dark = document.documentElement.classList.contains("dark");
  const bar = barFor(location.pathname);
  const base = BARS[bar === "header" && scrolled ? "raised" : bar][dark ? 1 : 0];
  const scrim = scrims.at(-1);
  const color = scrim ? blend(base, scrim) : base;
  metas.forEach((meta) => meta.setAttribute("content", color));
}

/** A backdrop opened (its CSS colour); the function it returns takes it away again. */
export function addScrim(color: string) {
  scrims.push(color);
  paintStatusBar();
  return () => {
    const i = scrims.lastIndexOf(color);
    if (i >= 0) scrims.splice(i, 1);
    paintStatusBar();
  };
}

/** The part of THEME_SCRIPT that picks the bar's colour before React runs: same tables. */
export const BAR_SCRIPT = `function b(on){var B=${JSON.stringify(BARS)},P=${JSON.stringify(PATH_BARS)},p=location.pathname.replace(/^\\/(bn|en)(?=\\/|$)/,"")||"/";return B[P[p]||"header"][on?1:0]}`;
