// Draws the app icon (a wallet, on a green gradient) into every file browsers and phones ask for.
// Run after changing the drawing: node scripts/make-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = new URL("../", import.meta.url);

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#064e3b"/><stop offset="1" stop-color="#10b981"/></linearGradient></defs>`;

/**
 * A wallet: the sign of the Balance tab (lucide's "wallet", the same paths), so the app's icon and
 * the place its money is shown are one drawing. Drawn in a 24-unit box; `scale` units across here.
 */
const WALLET_PATHS = `<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>`;
const wallet = (scale) =>
  `<g transform="translate(${50 - 12 * scale} ${50 - 12 * scale}) scale(${scale})" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${WALLET_PATHS}</g>`;
/** On the tiles: well inside the circle Android may crop the icon to. */
const MARK = wallet(2.7);

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${GRADIENT}${body}</svg>`;

/** Rounded tile, transparent corners: browser tab and the manifest's ordinary icons. */
const rounded = svg(`<rect width="100" height="100" rx="22" fill="url(#g)"/>${MARK}`);
/** Square tile: iOS and Android round the corners themselves. */
const square = svg(`<rect width="100" height="100" fill="url(#g)"/>${MARK}`);
/** For Android to crop (a circle on the splash screen): the square tile, as the wallet already sits inside the safe circle. */
const maskable = square;

/**
 * The notification badge (the small icon in the status bar): Android keeps only its shape and paints
 * it white, so the full-colour icon would be a white square. The wallet alone, on nothing, enlarged
 * to fill the badge.
 */
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${wallet(3.6)}</svg>`;

/**
 * The shortcuts under a long press on the app icon (manifest.ts): each its own sign in a coloured
 * circle, as Android apps' shortcuts have, in the colours the app uses for the same things (red for
 * spending, green for income). A little room around the circle, as Android draws its own.
 */
const shortcut = (fill, glyph) =>
  svg(`<circle cx="50" cy="50" r="46" fill="${fill}"/><g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>`);
const SHORTCUTS = {
  // An arrow up and out: money leaving.
  expense: shortcut("#e11d48", `<path d="M36 64L64 36"/><path d="M40 36h24v24"/>`),
  // An arrow down and in: money arriving.
  income: shortcut("#059669", `<path d="M64 36L36 64"/><path d="M36 40v24h24"/>`),
  // A microphone.
  voice: shortcut("#0f766e", `<rect x="42" y="24" width="16" height="30" rx="8" fill="#fff" stroke="none"/><path d="M32 48a18 18 0 0 0 36 0"/><path d="M50 66v10"/>`),
  // A speech bubble, on the app icon's own green.
  chat: shortcut("url(#g)", `<path transform="translate(20 20) scale(2.5)" stroke-width="2.8" d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>`),
};

const png = (source, size, path) =>
  sharp(Buffer.from(source), { density: (72 * size) / 100 })
    .resize(size, size)
    .png()
    .toFile(fileURLToPath(new URL(path, root)));

/** A .ico holding one PNG per size (every current browser and Windows reads PNG inside .ico). */
async function ico(source, sizes, path) {
  const images = await Promise.all(
    sizes.map((size) => sharp(Buffer.from(source), { density: (72 * size) / 100 }).resize(size, size).png().toBuffer()),
  );
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // 1 = icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((data, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(sizes[i] % 256, entry); // width, 0 means 256
    header.writeUInt8(sizes[i] % 256, entry + 1); // height
    header.writeUInt16LE(1, entry + 4); // colour planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  await writeFile(new URL(path, root), Buffer.concat([header, ...images]));
}

await mkdir(new URL("public/icons/", root), { recursive: true });
await writeFile(new URL("src/app/icon.svg", root), rounded + "\n");
await Promise.all([
  png(rounded, 192, "public/icons/icon-192.png"),
  png(rounded, 512, "public/icons/icon-512.png"),
  png(maskable, 512, "public/icons/icon-maskable-512.png"),
  png(badge, 96, "public/icons/icon-badge-96.png"),
  png(square, 180, "src/app/apple-icon.png"),
  ico(rounded, [16, 32, 48], "src/app/favicon.ico"),
  ...Object.entries(SHORTCUTS).map(([name, source]) => png(source, 192, `public/icons/icon-shortcut-${name}.png`)),
]);
console.log("Icons written.");
