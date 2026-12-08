// Draws the app icon (stacked cards on a green gradient) into every file browsers and phones ask for.
// Run after changing the drawing: node scripts/make-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = new URL("../", import.meta.url);

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#064e3b"/><stop offset="1" stop-color="#10b981"/></linearGradient></defs>`;

const CARDS = `<rect x="24" y="20" width="52" height="34" rx="7" fill="#fff" fill-opacity="0.22"/>
<rect x="20" y="32" width="60" height="38" rx="8" fill="#fff" fill-opacity="0.45"/>
<rect x="16" y="45" width="68" height="40" rx="9" fill="#fff"/>
<rect x="24" y="54" width="12" height="9" rx="2" fill="#fbbf24"/>
<rect x="24" y="74" width="30" height="4" rx="2" fill="#cbd5e1"/>`;

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${GRADIENT}${body}</svg>`;

/** Rounded tile, transparent corners: browser tab and the manifest's ordinary icons. */
const rounded = svg(`<rect width="100" height="100" rx="22" fill="url(#g)"/>${CARDS}`);
/** Square tile: iOS and Android round the corners themselves. */
const square = svg(`<rect width="100" height="100" fill="url(#g)"/>${CARDS}`);
/** Square tile with the cards shrunk into the circle Android may crop a maskable icon to. */
const maskable = svg(`<rect width="100" height="100" fill="url(#g)"/><g transform="translate(11 11) scale(0.78)">${CARDS}</g>`);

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
  png(square, 180, "src/app/apple-icon.png"),
  ico(rounded, [16, 32, 48], "src/app/favicon.ico"),
]);
console.log("Icons written.");
