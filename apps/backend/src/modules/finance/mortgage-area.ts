import type { Switches } from "../../features/switches";

/**
 * The Mortgage area's own switch, asked inside an account's transaction (assertMayAddMortgage). It
 * is part of no other area and has no lock of its own. The product's list reads its default here.
 */
export const MORTGAGE_AREA = {
  defaults: { mortgage: "on" },
  partOf: {},
  envAllows: () => true,
} as const satisfies Pick<Switches, "defaults" | "partOf" | "envAllows">;
