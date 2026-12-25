import { LegalNotice } from "../../entities/legal-notice.entity";
import { GIVEN_ONCE, OWNER, table } from "../../user-data/user-data";

export const LEGAL_NOTICES = table({
  entity: LegalNotice,
  key: "legalNotices",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["document", "version", "claimedAt", "sentAt", "skippedReason"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["claimedAt", "document", "version"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "the record of which legal change emails the person was sent is not financial data; without it a new send would email them again",
  },
  valueMap: {
    facts: {
      claimedAt: "legal-notice-sent",
      sentAt: "legal-notice-sent",
      skippedReason: "legal-notice-sent",
    },
    notFacts: {
      userId: OWNER,
      document: "which legal page the email was about (terms or privacy), part of the key",
      version: "which version of that page the email was about, part of the key",
    },
  },
});
