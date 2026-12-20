/**
 * Breathing room ("runway" and `monthsOfCover` in code) keeps nothing in the browser any more (E23). The saved
 * figure comes from the engine's financial picture; the estimate's two inputs are session-only
 * scenario inputs held in container memory. Its accounts and income are the saved figure's own
 * (owner, 20 Dec 2026), so it has no switches of its own.
 */

/** Session-only scenario inputs. Never written to storage and never read by a headline. */
export interface RunwayScenario {
  severanceLump: number;
  extraMonthlyCut: number;
}

/** Key older versions used for a saved account preference. Only ever removed now. */
export const RUNWAY_STORAGE_KEY = "flump_runway_calculator_settings";

/** Removes the account preference older versions saved in this browser. */
export function clearRunwaySettings(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(RUNWAY_STORAGE_KEY);
  } catch {
    // Storage disabled: nothing to remove.
  }
}

/** Current and savings accounts. Breathing room also counts investments: `countsTowardBreathingRoom`. */
export function isCashAccountType(type?: string): boolean {
  if (!type) {
    return false;
  }
  const t = type.toLowerCase().trim();
  return t === "current" || t === "saving" || t === "savings";
}
