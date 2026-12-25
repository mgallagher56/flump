import { BackendError } from "@flump/api-client";

/** The code every save is refused with while somebody looks around with an example. */
const EXAMPLE_READ_ONLY = "example_read_only";

export const isExampleReadOnly = (error: unknown): boolean =>
  error instanceof BackendError && error.code === EXAMPLE_READ_ONLY;

let listener: (() => void) | null = null;
/**
 * When something was pressed before the example's layer had loaded, which says so as it arrives.
 * Only for a while: a save refused after somebody left must not greet them in the next example.
 */
let missedAt = Number.NEGATIVE_INFINITY;
const MISSED_FOR_MS = 10_000;

/** Set by the example's own layer, which says that nothing is saved. */
export function onExampleRefusal(listen: (() => void) | null): void {
  listener = listen;
  if (listen && Date.now() - missedAt < MISSED_FOR_MS) {
    listen();
  }
  missedAt = Number.NEGATIVE_INFINITY;
}

/** Opens "This is an example". Only called in one. */
export function sayNotSaved(): void {
  if (listener) {
    listener();
  } else {
    missedAt = Date.now();
  }
}

/** Passes a refused save on to the example's layer. Any other error is nothing to do with it. */
export function reportExampleRefusal(error: unknown): void {
  if (isExampleReadOnly(error)) {
    sayNotSaved();
  }
}
