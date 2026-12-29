/**
 * Tiny iOS-style haptic helper.
 * navigator.vibrate is a no-op on iOS Safari and desktop, so every call is safe.
 */
export function haptic(pattern: number | number[] = 8): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern as number);
    }
  } catch {
    /* ignore unsupported environments */
  }
}

/** Subtle 8ms tick for taps, tab switches and drawer toggles. */
export const hapticTap = (): void => haptic(8);

/** Slightly richer pattern for destructive or confirming actions. */
export const hapticConfirm = (): void => haptic([6, 24, 6]);
