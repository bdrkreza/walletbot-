/**
 * Android's share sheet (WhatsApp, Messenger, Gmail, Drive…) from the app, for text and for
 * files. Where there is none (most computers), text is copied and a file is downloaded instead,
 * so the button always does something useful.
 */
export type ShareResult = "shared" | "copied" | "downloaded" | "cancelled" | "failed";

const cancelled = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/** Text to send: shared where the phone can, else copied to paste anywhere. */
export async function shareText(text: string, title?: string): Promise<ShareResult> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch (e) {
      if (cancelled(e)) return "cancelled";
      // Not allowed here: fall through to copying.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Whether this is a phone that can share files: there, sharing beats a download in a folder. */
export function canShareFiles() {
  try {
    if (!matchMedia("(pointer: coarse)").matches || !navigator.canShare) return false;
    return navigator.canShare({ files: [new File([""], "x.csv", { type: "text/csv" })] });
  } catch {
    return false;
  }
}

/** The file name the server gave (Content-Disposition), or the one we'd use. */
function fileName(res: Response, fallback: string) {
  const header = res.headers.get("Content-Disposition") ?? "";
  return /filename="?([^";]+)"?/.exec(header)?.[1] ?? fallback;
}

/**
 * Fetches a file from the app (a CSV export) and opens the share sheet with it. If the phone
 * won't share it after all (the moment of the tap has passed while it downloaded, say), it is
 * saved as an ordinary download, so nothing is lost.
 */
export async function shareDownload(href: string, fallbackName: string, title?: string): Promise<ShareResult> {
  let file: File;
  try {
    const res = await fetch(href);
    if (!res.ok) return "failed";
    const blob = await res.blob();
    file = new File([blob], fileName(res, fallbackName), { type: blob.type || "text/csv" });
  } catch {
    return "failed";
  }
  return shareFile(file, title);
}

/**
 * A file made on the phone (a picture, say) to the share sheet; where the phone won't share it,
 * it is saved as an ordinary download, so nothing is lost.
 */
export async function shareFile(file: File, title?: string): Promise<Exclude<ShareResult, "copied" | "failed">> {
  try {
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
  } catch (e) {
    if (cancelled(e)) return "cancelled";
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
