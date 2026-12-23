import { TERMS_DOCUMENT } from "@flump/copy/legalTerms";
import type { FC } from "react";
import { LegalDocumentSections, LegalPage } from "../../components/LegalPage/LegalPage";

/** Terms of use (E19 C2). The words are in `@flump/copy/legalTerms`, which the phone app shows too. */
export const TermsPage: FC = () => (
  <LegalPage description={TERMS_DOCUMENT.description} intro={TERMS_DOCUMENT.intro} page="terms">
    <LegalDocumentSections document={TERMS_DOCUMENT} />
  </LegalPage>
);
