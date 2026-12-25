import { BackendError } from "@flump/api-client";

/** The code every save is refused with while somebody looks around with an example. */
const EXAMPLE_READ_ONLY = "example_read_only";

export const isExampleReadOnly = (error: unknown): boolean =>
  error instanceof BackendError && error.code === EXAMPLE_READ_ONLY;

let listener: (() => void) | null = null;
/** Something was pressed before the example's layer had loaded: it says so as it arrives. */
let missed = false;

/** Set by the example's own layer, which says that nothing is saved. */
export function onExampleRefusal(listen: (() => void) | null): void {
  listener = listen;
  if (listen && missed) {
    missed = false;
    listen();
  }
}

/** Opens "This is an example". Only called in one. */
export function sayNotSaved(): void {
  missed = listener === null;
  listener?.();
}

/** Passes a refused save on to the example's layer. Any other error is nothing to do with it. */
export function reportExampleRefusal(error: unknown): void {
  if (isExampleReadOnly(error)) {
    sayNotSaved();
  }
}
