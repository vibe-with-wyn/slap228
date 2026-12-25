"use client";

/**
 * Progressive-enhancement View Transitions API wrapper for crisp shared-state
 * transitions across Slap228 routes. Falls back immediately when unsupported.
 */
export function runViewTransition(update: () => void) {
  if (
    typeof document !== "undefined" &&
    "startViewTransition" in document &&
    typeof (document as Document & { startViewTransition?: (cb: () => void) => unknown })
      .startViewTransition === "function"
  ) {
    (
      document as Document & { startViewTransition: (cb: () => void) => unknown }
    ).startViewTransition(update);
  } else {
    update();
  }
}
