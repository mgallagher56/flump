import type { LegalDocumentKey, LegalDocumentResponse } from "@flump/api-contract";
import { LEGAL_REVIEW_NOTE } from "@flump/business-details";
import { legalPage } from "@flump/business-details/legal-pages";
import { legalRuns } from "@flump/copy/legalDocument";
import type { LegalDocument } from "@flump/copy/legalDocument";
import { PRIVACY_DOCUMENT } from "@flump/copy/legalPrivacy";
import { TERMS_DOCUMENT } from "@flump/copy/legalTerms";

const DOCUMENTS: Readonly<Record<LegalDocumentKey, LegalDocument>> = {
  terms: TERMS_DOCUMENT,
  privacy: PRIVACY_DOCUMENT,
};

/** A legal page's words with its title and newest version, as the website's page shows them. */
export function legalDocumentResponse(key: LegalDocumentKey): LegalDocumentResponse {
  const { title, version, updated } = legalPage(key);
  const { intro, sections } = DOCUMENTS[key];
  return {
    title,
    version,
    updated,
    reviewNote: LEGAL_REVIEW_NOTE,
    intro,
    sections: sections.map((section) => ({
      id: section.id,
      title: section.title,
      blocks: section.blocks.map(({ kind, lines }) => ({ kind, lines: lines.map(legalRuns) })),
    })),
  };
}
