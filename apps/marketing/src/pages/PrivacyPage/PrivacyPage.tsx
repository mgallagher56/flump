import { PRIVACY_DOCUMENT } from "@flump/copy/legalPrivacy";
import type { FC } from "react";
import { LegalDocumentSections, LegalPage } from "../../components/LegalPage/LegalPage";

/** Privacy notice (E19 C1). The words are in `@flump/copy/legalPrivacy`, which the phone app shows too. */
export const PrivacyPage: FC = () => (
  <LegalPage
    description={PRIVACY_DOCUMENT.description}
    intro={PRIVACY_DOCUMENT.intro}
    page="privacy"
  >
    <LegalDocumentSections document={PRIVACY_DOCUMENT} />
  </LegalPage>
);
