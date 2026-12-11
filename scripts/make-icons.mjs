// Draws the app icon (a wallet with a sound wave, on a green gradient) into every file browsers and phones ask for.
// Run after changing the drawing: node scripts/make-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = new URL("../", import.meta.url);

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#064e3b"/><stop offset="1" stop-color="#10b981"/></linearGradient></defs>`;

/** A wallet with a sound wave in it: "keep your accounts just by talking". */
const VOICE = `<path d="M24 38l34-9v9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="22" y="38" width="56" height="38" rx="9" fill="#fff"/>
<g stroke="#12805a" stroke-width="4.5" stroke-linecap="round"><path d="M36 52v10"/><path d="M44 47v20"/><path d="M52 50v14"/><path d="M60 54v6"/></g>`;

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${GRADIENT}${body}</svg>`;

/** Rounded tile, transparent corners: browser tab and the manifest's ordinary icons. */
const rounded = svg(`<rect width="100" height="100" rx="22" fill="url(#g)"/>${VOICE}`);
/** Square tile: iOS and Android round the corners themselves. */
const square = svg(`<rect width="100" height="100" fill="url(#g)"/>${VOICE}`);
/** For Android to crop (a circle on the splash screen): the square tile, as the wallet already sits inside the safe circle. */
const maskable = square;

/**
 * The notification badge (the small icon in the status bar): Android keeps only its shape and paints
 * it white, so the full-colour icon became a white square. The wallet alone, its sound wave cut out,
 * enlarged to fill the badge.
 */
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><g transform="translate(50 52.5) scale(1.4) translate(-50 -52.5)">${VOICE.replace('stroke="#12805a"', 'stroke="#000"')}</g></mask></defs><rect width="100" height="100" fill="#fff" mask="url(#m)"/></svg>`;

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
]);
console.log("Icons written.");
