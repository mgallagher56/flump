import type { LegalPageKey } from "./index.js";

/**
 * The newest version of each legal page and the day it was written: all that the website's legal
 * pages show of it. A separate entry point, so that those pages do not load every version there has
 * been (`legalPages.ts`). A test holds it to the top of each page's `history` there.
 */
export const LEGAL_VERSIONS: Readonly<Record<LegalPageKey, { version: string; updated: string }>> =
  {
    privacy: { version: "0.25", updated: "26 December 2026" },
    terms: { version: "0.14", updated: "26 December 2026" },
    cookies: { version: "0.14", updated: "26 December 2026" },
    accessibility: { version: "0.2", updated: "24 December 2026" },
  };
