import { NewsSubscription } from "../../entities/news-subscription.entity";
import { GIVEN_ONCE, OWNER, table } from "../../user-data/user-data";

export const NEWS_EMAILS = table({
  entity: NewsSubscription,
  key: "newsEmails",
  // A trigger on this table queues the contact at Resend for deletion with the row.
  deleteOnErasure: true,
  export: {
    shape: "object",
    columns: [
      "subscribed",
      "consentedAt",
      "consentVersion",
      "source",
      "unsubscribedAt",
      "unsubscribeSource",
      "updatedAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      id: "an internal row id that means nothing outside the database",
      contactId: "Resend's id for the person's place on the list; it says nothing about them",
      addressCode: "always empty here: only a website sign-up with no account has one",
      syncDueAt: "bookkeeping: when Resend is next told of a change",
    },
    orderBy: ["updatedAt"],
    batchSize: 1,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "a consent to news emails is not financial data; a reset must not put anyone on or off the list",
  },
  valueMap: {
    facts: {
      subscribed: "news-email-consent",
      consentedAt: "news-email-consent",
      consentVersion: "news-email-consent",
      source: "news-email-consent",
      unsubscribedAt: "news-email-consent",
      unsubscribeSource: "news-email-consent",
    },
    notFacts: {
      id: "an internal row id",
      userId: OWNER,
      contactId: "Resend's id for the same person, so that a change reaches the right contact",
      addressCode: "a one-way code of the address, only while no account holds the row",
      syncDueAt: "bookkeeping: when Resend is next told of a change",
      updatedAt: "bookkeeping: when the row last changed",
    },
  },
});
