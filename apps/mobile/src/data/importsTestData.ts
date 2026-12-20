import type { ImportBatch } from "@flump/finance-engine/imports";

/**
 * An import as the backend sends it: the engine's fixtures, plus the `validationErrors` list the
 * contract requires on every batch (the review model does not read it).
 */
export const onTheWire = (batch: ImportBatch) => ({ ...batch, validationErrors: [] });

/** The cursor a list read was sent with. */
export const cursorOf = (query: unknown) =>
  query && typeof query === "object" && "cursor" in query && typeof query.cursor === "string"
    ? query.cursor
    : undefined;
