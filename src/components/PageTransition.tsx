import { ViewTransition, type ReactNode } from "react";

/**
 * Moving to another screen fades through, as Android apps do: the old screen fades out quickly,
 * the new one fades in while rising a little. Wrapped around each page (not the layout, which
 * stays put, so it never enters or leaves). The CSS is in globals.css under "Page transitions".
 *
 * Only a move to another screen animates: a refresh, a saved change or data arriving into the
 * skeleton does not (default="none"). Neither does the back button, by React's choice, so
 * scroll positions and typed text come back as they were. Browsers without view transitions
 * simply switch screens as before.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
