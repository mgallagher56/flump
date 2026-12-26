import { SignUpAdvert } from "../../entities/sign-up-advert.entity";
import { GIVEN_ONCE, OWNER, table } from "../../user-data/user-data";

export const SIGN_UP_ADVERT = table({
  entity: SignUpAdvert,
  key: "signUpAdvert",
  deleteOnErasure: true,
  export: {
    shape: "object",
    columns: ["advert", "accepted", "savedAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["savedAt"],
    batchSize: 1,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason: "which advert brought the person is not financial data; Settings takes it away",
  },
  valueMap: {
    facts: {
      advert: "sign-up-advert",
      accepted: "sign-up-advert",
      savedAt: "sign-up-advert",
    },
    notFacts: { userId: OWNER },
  },
});
