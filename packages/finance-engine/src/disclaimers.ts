/**
 * Canonical notice strings (E29-T7, E19 C5 slice). One source for every surface that must say
 * "guidance, not advice". Keep regulator wording out of this file: the claims guard bans it and
 * the owner writes regulatory-status copy (E7).
 */

import { PRODUCT } from "@flump/product";

/**
 * The always-visible part of the projection notice (owner decision, 19 December 2026). It is the
 * first sentence of `PROJECTION_NOTICE` and is never hidden, collapsed or reworded.
 */
export const PROJECTION_NOTICE_SHORT = "Guidance, not advice.";

/** Same text as `PROJECTION_NOTICE_TEXT` in `packages/ui` `ProjectionNotice.tsx`. */
export const PROJECTION_NOTICE = `Guidance, not advice. ${PRODUCT.name} works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.`;

/** The standard line beside any investment return, past or assumed. */
export const INVESTMENT_RISK_NOTICE = "Investment returns can go down as well as up.";

/** Carried by every MCP tool result (E17-N8 envelope, E29-T6 policy). */
export const MCP_NOTICE = `Calculations from figures held in ${PRODUCT.name}. Guidance, not advice. Unverified.`;

/** Friends-beta notice (E19 C1 and C2 embed this). */
export const BETA_NOTICE = `${PRODUCT.name} is a test service. It gives guidance and calculations, not advice. These terms are unreviewed.`;

/** Standing notice for standalone mortgage affordability and payment estimates (E39 section 6). */
export const MORTGAGE_ESTIMATE_STANDALONE_NOTICE =
  "This is an estimate from your figures and the assumptions shown. It is not a lender's decision or a mortgage offer.";

const regulatoryStatusError = (): never => {
  throw new Error(
    "REGULATORY_STATUS is a placeholder: regulatory-status wording is owner-only (E7). Do not render it.",
  );
};

/**
 * Placeholder for regulatory-status wording. Any use throws, so it cannot ship by accident. Marked
 * pure so a bundle that imports another notice from this file drops the proxy and its message
 * (the marketing pages' weight budget, 19 December 2026).
 */
export const REGULATORY_STATUS: string = /* @__PURE__ */ new Proxy(
  {},
  {
    get: regulatoryStatusError,
    has: regulatoryStatusError,
    ownKeys: regulatoryStatusError,
    getPrototypeOf: regulatoryStatusError,
  },
) as unknown as string;
