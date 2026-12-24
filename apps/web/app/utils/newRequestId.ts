/**
 * A fresh id for a save, sent as (or as the prefix of) its idempotency key. Always from the Web
 * Crypto random source: `randomUUID` where the page is a secure context, else 16 bytes from
 * `getRandomValues`, which works in any context.
 */
export const newRequestId = (): string => {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};
