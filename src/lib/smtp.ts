import { randomUUID } from "node:crypto";
import tls from "node:tls";

/**
 * Sends one plain-text email over SMTP with TLS from the first byte (port 465, as Gmail and most
 * providers offer). Small on purpose: the app only sends a code or a link now and then.
 *
 * Set in the environment (Vercel → Settings → Environment Variables):
 *   SMTP_USER  the account, e.g. the Gmail address
 *   SMTP_PASS  its app password (for Gmail: an App password, not the account password)
 *   SMTP_HOST  optional, default smtp.gmail.com
 *   SMTP_PORT  optional, default 465
 *   SMTP_FROM  optional, the From address, default SMTP_USER
 */
export class MailNotSetUp extends Error {}

export const mailReady = () => !!process.env.SMTP_USER && !!process.env.SMTP_PASS;

const TIMEOUT_MS = 15_000;
const NAME = "My Wallet";

/** No line breaks: they would let a value add headers of its own. */
const oneLine = (v: string) => {
  if (/[\r\n]/.test(v)) throw new Error("line break in a mail header");
  return v;
};

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const wrap = (s: string) => s.replace(/.{1,76}/g, "$&\r\n");

export async function sendMail({ to, subject, text }: { to: string; subject: string; text: string }) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new MailNotSetUp("SMTP_USER / SMTP_PASS not set");
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const from = oneLine(process.env.SMTP_FROM || user);
  oneLine(to);

  const message = [
    `From: =?UTF-8?B?${b64(NAME)}?= <${from}>`,
    `To: <${to}>`,
    `Subject: =?UTF-8?B?${b64(oneLine(subject))}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@${from.split("@")[1] ?? "localhost"}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    // Base64 lines never start with ".", so the body needs no dot-stuffing.
    wrap(b64(text)),
  ].join("\r\n");

  const socket = tls.connect({ host, port, servername: host });
  socket.setTimeout(TIMEOUT_MS);
  let buffer = "";
  const waiting: ((line: string) => void)[] = [];
  const lines: string[] = [];
  let failure: Error | null = null;

  socket.setEncoding("utf8");
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    let at;
    while ((at = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 2);
      // "250-…" lines go on; "250 …" ends a reply.
      if (/^\d{3} /.test(line) || /^\d{3}$/.test(line)) {
        const next = waiting.shift();
        if (next) next(line);
        else lines.push(line);
      }
    }
  });
  const fail = (e: Error) => {
    failure = e;
    while (waiting.length) waiting.shift()!("");
  };
  socket.on("error", fail);
  socket.on("timeout", () => {
    fail(new Error("SMTP timed out"));
    socket.destroy();
  });

  const reply = () =>
    new Promise<string>((resolve, reject) => {
      if (failure) return reject(failure);
      const ready = lines.shift();
      if (ready !== undefined) return resolve(ready);
      waiting.push((line) => (failure ? reject(failure) : resolve(line)));
    });
  const expect = async (code: string, send?: string) => {
    if (send !== undefined) socket.write(`${send}\r\n`);
    const line = await reply();
    if (!line.startsWith(code)) throw new Error(`SMTP: ${line.slice(0, 120)}`);
  };

  try {
    await expect("220");
    await expect("250", "EHLO bdwallet");
    await expect("235", `AUTH PLAIN ${Buffer.from(`\0${user}\0${pass}`).toString("base64")}`);
    await expect("250", `MAIL FROM:<${from}>`);
    await expect("250", `RCPT TO:<${to}>`);
    await expect("354", "DATA");
    await expect("250", `${message}\r\n.`);
    socket.write("QUIT\r\n");
  } finally {
    socket.end();
  }
}
