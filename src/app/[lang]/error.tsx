"use client";

import ErrorScreen from "@/components/ErrorScreen";

/** A failed load or save on this part of the app: a "try again" screen, not a crash. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
