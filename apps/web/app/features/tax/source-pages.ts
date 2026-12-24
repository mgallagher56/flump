import { SELF_ASSESSMENT_SOURCE_ORDER } from "@flump/finance-engine";
import type { TaxSource } from "@flump/finance-engine";

/** True for an income source with its own page (the engine's source order). */
export const isSourcePageSource = (value: string | undefined): value is TaxSource =>
  (SELF_ASSESSMENT_SOURCE_ORDER as ReadonlyArray<string>).includes(value ?? "");
