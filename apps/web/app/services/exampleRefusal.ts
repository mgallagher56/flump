import { BackendError } from "@flump/api-client";

/** The code every save is refused with while somebody looks around with an example. */
const EXAMPLE_READ_ONLY = "example_read_only";

export const isExampleReadOnly = (error: unknown): boolean =>
  error instanceof BackendError && error.code === EXAMPLE_READ_ONLY;

let listener: (() => void) | null = null;

/** Set by the example's own layer, which says that nothing is saved. */
export function onExampleRefusal(listen: (() => void) | null): void {
  listener = listen;
}

/** Opens "This is an example". Nothing listens outside an example, so there it does nothing. */
export function sayNotSaved(): void {
  listener?.();
}

/** Passes a refused save on to the example's layer. Any other error is nothing to do with it. */
export function reportExampleRefusal(error: unknown): void {
  if (isExampleReadOnly(error)) {
    sayNotSaved();
  }
}
