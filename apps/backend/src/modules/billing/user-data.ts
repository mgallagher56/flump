import { BillingCustomer } from "../../entities/billing-customer.entity";
import { EntitlementGrant } from "../../entities/entitlement-grant.entity";
import { PlusEmail } from "../../entities/plus-email.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, table, WRITTEN_AT } from "../../user-data/user-data";

export const ENTITLEMENT_GRANTS = table({
  entity: EntitlementGrant,
  key: "entitlementGrants",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "source",
      "plan",
      "providerRef",
      "status",
      "currentPeriodEnd",
      "endedReason",
      "people",
      "purchasedAt",
      "refundDecidedAt",
      "attributedAt",
      "createdAt",
      "updatedAt",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "entitlements to the paid plan are not financial data; a reset must not end a paid plan",
  },
  valueMap: {
    facts: {
      source: "plus-entitlement",
      plan: "plus-entitlement",
      providerRef: "plus-entitlement",
      status: "plus-entitlement",
      currentPeriodEnd: "plus-entitlement",
      endedReason: "plus-entitlement",
      people: "plus-entitlement",
      purchasedAt: "plus-entitlement",
      refundDecidedAt: "plus-entitlement",
      attributedAt: "plus-entitlement",
    },
    notFacts: {
      id: ROW_ID,
      userId: OWNER,
      createdAt: WRITTEN_AT,
      updatedAt: WRITTEN_AT,
    },
  },
});

export const BILLING_CUSTOMER = table({
  entity: BillingCustomer,
  key: "billingCustomer",
  deleteOnErasure: true,
  export: {
    shape: "object",
    columns: ["stripeCustomerId", "createdAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["createdAt"],
    batchSize: 100,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason: "billing customer record is not financial data; a reset must not unlink a paid plan",
  },
  valueMap: {
    facts: {
      stripeCustomerId: "billing-customer",
    },
    notFacts: {
      userId: OWNER,
      createdAt: WRITTEN_AT,
    },
  },
});

export const PLUS_EMAILS = table({
  entity: PlusEmail,
  key: "plusEmails",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["providerRef", "kind", "aboutAt", "createdAt", "sentAt", "outcome"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["createdAt", "providerRef", "kind"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "the record of emails about the paid plan is not financial data, and it proves that the notices the law asks for were sent",
  },
  valueMap: {
    facts: {
      kind: "plus-email-sent",
      aboutAt: "plus-email-sent",
      createdAt: "plus-email-sent",
      sentAt: "plus-email-sent",
      outcome: "plus-email-sent",
    },
    notFacts: {
      userId: OWNER,
      providerRef: "the Stripe subscription the email is about, part of the key",
    },
  },
});
