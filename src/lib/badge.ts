/**
 * The number on the app's icon (Android, and installed apps on computers), as other apps show
 * unread messages: here, the notifications the bell has not shown yet. Zero clears it.
 * Where icons can't carry a badge, nothing happens.
 */
export function setIconBadge(count: number) {
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    const done = count > 0 ? nav.setAppBadge?.(count) : nav.clearAppBadge?.();
    // Refused when the app is not installed: nothing to show it on, nothing to report.
    done?.catch(() => {});
  } catch {
    // Not available here.
  }
}
