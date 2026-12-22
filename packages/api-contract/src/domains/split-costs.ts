import { z } from "zod";
import {
  Currency,
  EncryptedStoreName,
  IsoDate,
  IsoDateTime,
  PositiveMoney,
  ResponseMoney,
  Uuid,
} from "../primitives.js";

/**
 * Split costs (owner, 22 December 2026): a group of people sharing the costs of a trip, a flat or
 * anything else. Free for everyone, always: no route here may ever depend on Flump Plus.
 *
 * - A group has one currency. A cost paid in another keeps both amounts.
 * - People are added by name. Some of them have a Flump account (`hasFlump`), and only those can
 *   change anything. Nobody is in charge: everyone with an account in the group can do the same.
 * - The app makes the id of a group, a person, a cost and a payment, so sending one twice never adds
 *   it twice, and the same id with other details is a 409. A cost's id also decides who takes its odd penny (`splitCost` in the finance engine),
 *   so what the app shows before saving is what is saved.
 * - The API sends what was put in and each person's part. Balances and the settling list come from
 *   the finance engine (`groupBalances`, `settleUp`), the same on every screen and with no signal.
 * - A group can have one share link. Anyone with it can look at the group without an account
 *   (`POST /split-links/open`, the only public route here, which changes nothing), and with an account
 *   can take a place in it (`POST /split-links/join`).
 * - Flump keeps a record only. It never moves money and has nowhere to put bank details.
 */

/**
 * Ceilings that stop misuse, the same for everyone and far above any real group. Never a plan limit.
 */
export const SPLIT_COSTS_LIMITS = {
  groups: 200,
  people: 50,
  costs: 2000,
  payments: 2000,
} as const;

/** The newest changes `GET /split-groups/:id/activity` answers with. */
export const SPLIT_ACTIVITY_LIMIT = 200;

/** A first name or nickname, or a group's name. Stored encrypted. */
export const SPLIT_NAME_MAX = 60;
export const SPLIT_WHAT_MAX = 120;

const ShortName = EncryptedStoreName.refine(
  (v) => v.length <= SPLIT_NAME_MAX,
  `must be at most ${SPLIT_NAME_MAX} characters`,
);

/**
 * An id the app sends, in small letters as it is stored and sent back: a cost's id decides who takes
 * its odd penny, so the same id in capitals has to count as the same.
 */
const SentId = Uuid.toLowerCase();

/** Exactly a number of pennies: what is accepted is what is stored, with nothing rounded away. */
const isWholePennies = (v: number): boolean => Math.round(v * 100) / 100 === v;

export const SplitMethodSchema = z.enum(["equal", "shares", "exact"]);

/** One person a cost is split between. `shares` for shares, `amount` for exact parts. */
export const SplitCostPersonRequest = z.strictObject({
  personId: SentId,
  shares: z.number().int().min(1).max(1000).optional(),
  amount: z
    .number()
    .finite()
    .min(0)
    .lt(1e10)
    .refine(isWholePennies, "at most 2 decimal places")
    .optional(),
});

/**
 * What was really paid, when it was in another currency. `rate` is how much of that currency one
 * unit of the group's buys (£1 is €1.16). Null when the person typed what their bank charged.
 */
export const SplitOriginalAmount = z.strictObject({
  amount: PositiveMoney,
  currency: Currency,
  rate: z.number().finite().gt(0).lt(1e9).nullable(),
});
export type SplitOriginalAmount = z.infer<typeof SplitOriginalAmount>;

const costFields = {
  what: EncryptedStoreName,
  amount: PositiveMoney,
  /** The person who paid. */
  paidBy: SentId,
  date: IsoDate,
  method: SplitMethodSchema,
  people: z.array(SplitCostPersonRequest).min(1).max(SPLIT_COSTS_LIMITS.people),
  original: SplitOriginalAmount.nullable().optional(),
};

export const SplitGroupParams = z.strictObject({ id: Uuid });
export const SplitPersonParams = z.strictObject({ id: Uuid, personId: Uuid });
export const SplitCostParams = z.strictObject({ id: Uuid, costId: Uuid });
export const SplitPaymentParams = z.strictObject({ id: Uuid, paymentId: Uuid });

export const SplitPersonRequest = z.strictObject({ id: SentId, name: ShortName });
export type SplitPersonRequest = z.infer<typeof SplitPersonRequest>;

/** POST /split-groups. `me` is the caller; `people` is everyone else. */
export const CreateSplitGroupRequest = z.strictObject({
  id: SentId,
  name: ShortName,
  /** Left out: the caller's own currency. */
  currency: Currency.optional(),
  me: SplitPersonRequest,
  people: z.array(SplitPersonRequest).max(SPLIT_COSTS_LIMITS.people - 1),
});
export type CreateSplitGroupRequest = z.infer<typeof CreateSplitGroupRequest>;

/** PATCH /split-groups/:id. The currency can change only while the group has no costs or payments. */
export const UpdateSplitGroupRequest = z
  .strictObject({ name: ShortName.optional(), currency: Currency.optional() })
  .refine((v) => Object.keys(v).length > 0, "nothing to change");
export type UpdateSplitGroupRequest = z.infer<typeof UpdateSplitGroupRequest>;

/** PATCH /split-groups/:id/people/:personId. `hasLeft` tells the apps to leave them out of new costs. */
export const UpdateSplitPersonRequest = z
  .strictObject({ name: ShortName.optional(), hasLeft: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, "nothing to change");
export type UpdateSplitPersonRequest = z.infer<typeof UpdateSplitPersonRequest>;

export const AddSplitCostRequest = z.strictObject({ id: SentId, ...costFields });
export type AddSplitCostRequest = z.infer<typeof AddSplitCostRequest>;

/** PATCH /split-groups/:id/costs/:costId: the whole cost as the form now has it. */
export const UpdateSplitCostRequest = z.strictObject(costFields);
export type UpdateSplitCostRequest = z.infer<typeof UpdateSplitCostRequest>;

export const AddSplitPaymentRequest = z
  .strictObject({ id: SentId, from: SentId, to: SentId, amount: PositiveMoney, date: IsoDate })
  .refine((v) => v.from !== v.to, "from and to must be two people");
export type AddSplitPaymentRequest = z.infer<typeof AddSplitPaymentRequest>;

/**
 * POST /split-groups/:id/leave. The last person with a Flump account to leave deletes the group for
 * good, so `deletesGroup` says whether the person was told that. A 409 when they were not.
 */
export const LeaveSplitGroupRequest = z.strictObject({ deletesGroup: z.boolean() });
export type LeaveSplitGroupRequest = z.infer<typeof LeaveSplitGroupRequest>;

/** POST /split-groups/:id/costs/:costId/restore: puts a deleted cost back as it was. */
export const RestoreSplitCostRequest = z.strictObject({});
export type RestoreSplitCostRequest = z.infer<typeof RestoreSplitCostRequest>;

export const SplitPersonDto = z.strictObject({
  id: Uuid,
  /** Null once they delete their Flump account: shown as "Former member". */
  name: z.string().nullable(),
  /** Whether they have a Flump account in this group. Never which one. */
  hasFlump: z.boolean(),
  hasLeft: z.boolean(),
  /**
   * Whether the caller can end this person's access: they have an account in the group and joined
   * after the caller did.
   */
  canEndAccess: z.boolean().optional(),
  updatedAt: IsoDateTime,
});
export type SplitPersonDto = z.infer<typeof SplitPersonDto>;

export const SplitCostDto = z.strictObject({
  id: Uuid,
  what: z.string(),
  amount: ResponseMoney,
  paidBy: Uuid,
  date: IsoDate,
  method: SplitMethodSchema,
  /** Each person's part. They always add up to `amount`. `shares` is null unless split by shares. */
  parts: z.array(
    z.strictObject({
      personId: Uuid,
      amount: ResponseMoney,
      shares: z.number().int().nullable(),
    }),
  ),
  original: SplitOriginalAmount.nullable(),
  /** Who added it. Null when that person was taken out of the group. */
  addedBy: Uuid.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type SplitCostDto = z.infer<typeof SplitCostDto>;

export const SplitPaymentDto = z.strictObject({
  id: Uuid,
  from: Uuid,
  to: Uuid,
  amount: ResponseMoney,
  date: IsoDate,
  createdAt: IsoDateTime,
});
export type SplitPaymentDto = z.infer<typeof SplitPaymentDto>;

/** One line of GET /split-groups, so the list needs no other read. */
export const SplitGroupSummaryDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  currency: Currency,
  peopleCount: z.number().int(),
  costCount: z.number().int(),
  /** The caller's part of every cost: what the group cost them. */
  yourCost: ResponseMoney,
  /** Above zero: the group owes the caller. Below zero: the caller owes it. */
  yourBalance: ResponseMoney,
  /** There are costs, and everyone is at zero. */
  allSettled: z.boolean(),
  lastUsedAt: IsoDateTime,
});
export type SplitGroupSummaryDto = z.infer<typeof SplitGroupSummaryDto>;

/** GET /split-groups: the caller's groups, last used first. */
export const SplitGroupListResponse = z.strictObject({ groups: z.array(SplitGroupSummaryDto) });
export type SplitGroupListResponse = z.infer<typeof SplitGroupListResponse>;

/** GET /split-groups/:id: people in the order they were added, costs and payments newest first. */
export const SplitGroupResponse = z.strictObject({
  id: Uuid,
  name: z.string(),
  currency: Currency,
  /** Which of `people` the caller is. */
  you: Uuid,
  people: z.array(SplitPersonDto),
  costs: z.array(SplitCostDto),
  payments: z.array(SplitPaymentDto),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type SplitGroupResponse = z.infer<typeof SplitGroupResponse>;

export const SplitPersonResponse = z.strictObject({ person: SplitPersonDto });
export type SplitPersonResponse = z.infer<typeof SplitPersonResponse>;
export const SplitCostResponse = z.strictObject({ cost: SplitCostDto });
export type SplitCostResponse = z.infer<typeof SplitCostResponse>;
export const SplitPaymentResponse = z.strictObject({ payment: SplitPaymentDto });
export type SplitPaymentResponse = z.infer<typeof SplitPaymentResponse>;
/** What a delete answers: the id of what went. */
export const SplitRemovedResponse = z.strictObject({ id: Uuid });
export type SplitRemovedResponse = z.infer<typeof SplitRemovedResponse>;
export const LeaveSplitGroupResponse = z.strictObject({ groupDeleted: z.boolean() });
export type LeaveSplitGroupResponse = z.infer<typeof LeaveSplitGroupResponse>;

export const SPLIT_ACTIVITY_KINDS = [
  "costAdded",
  "costChanged",
  "costDeleted",
  "costRestored",
  "paymentAdded",
  "paymentDeleted",
  "personAdded",
  "personLeft",
  "personJoined",
  "accessEnded",
  "linkOn",
  "linkOff",
] as const;
export const SplitActivityKind = z.enum(SPLIT_ACTIVITY_KINDS);
export type SplitActivityKind = z.infer<typeof SplitActivityKind>;

/** The parts of a cost a change can touch. */
export const SPLIT_COST_CHANGES = ["what", "amount", "paidBy", "date", "split"] as const;
export const SplitCostChange = z.enum(SPLIT_COST_CHANGES);
export type SplitCostChange = z.infer<typeof SplitCostChange>;

/** One thing somebody did. */
export const SplitActivityDto = z.strictObject({
  id: Uuid,
  kind: SplitActivityKind,
  /** Who did it. Null when that person was taken out of the group. */
  by: Uuid.nullable(),
  costId: Uuid.nullable(),
  /** The person it is about, for `personAdded`, `personLeft`, `personJoined` and `accessEnded`. */
  personId: Uuid.nullable(),
  /** What a cost was for before the change, or when it was added, deleted or put back. */
  what: z.string().nullable(),
  /** The amount before the change, or of the cost or payment itself. */
  amount: ResponseMoney.nullable(),
  /** What changed, for `costChanged`. */
  changed: z.array(SplitCostChange),
  /** Whether `POST /split-groups/:id/costs/:costId/restore` can put this cost back now. */
  canRestore: z.boolean(),
  at: IsoDateTime,
});
export type SplitActivityDto = z.infer<typeof SplitActivityDto>;

/** GET /split-groups/:id/activity: the newest `SPLIT_ACTIVITY_LIMIT` changes, newest first. */
export const SplitActivityResponse = z.strictObject({ activity: z.array(SplitActivityDto) });
export type SplitActivityResponse = z.infer<typeof SplitActivityResponse>;

/** A share link's secret: 32 random bytes, base64url without padding (43 characters). */
export const SplitLinkToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/**
 * GET, POST and DELETE /split-groups/:id/link: the group's share link, or null while it is off.
 * Everyone in the group with an account can read it, so any of them can send it on. POST answers
 * with the link there is, or makes one. After DELETE the old link never works again.
 */
export const SplitLinkResponse = z.strictObject({
  link: z.strictObject({ token: SplitLinkToken }).nullable(),
});
export type SplitLinkResponse = z.infer<typeof SplitLinkResponse>;
export const TurnOnSplitLinkRequest = z.strictObject({});
export type TurnOnSplitLinkRequest = z.infer<typeof TurnOnSplitLinkRequest>;

/** POST /split-links/open. The token goes in the body, so it is in no address and no log. */
export const OpenSplitLinkRequest = z.strictObject({ token: SplitLinkToken });
export type OpenSplitLinkRequest = z.infer<typeof OpenSplitLinkRequest>;

/**
 * What a share link shows, with no account: names, costs, payments and what the balances are worked
 * out from. Never who has a Flump account, who added a cost, what was changed or the group's id.
 */
export const SharedSplitGroupResponse = z.strictObject({
  name: z.string(),
  currency: Currency,
  people: z.array(SplitPersonDto.pick({ id: true, name: true, hasLeft: true })),
  costs: z.array(
    SplitCostDto.pick({ id: true, what: true, amount: true, paidBy: true, date: true }).extend({
      parts: z.array(z.strictObject({ personId: Uuid, amount: ResponseMoney })),
      original: SplitOriginalAmount.nullable(),
    }),
  ),
  payments: z.array(
    SplitPaymentDto.pick({ id: true, from: true, to: true, amount: true, date: true }),
  ),
});
export type SharedSplitGroupResponse = z.infer<typeof SharedSplitGroupResponse>;

/**
 * POST /split-links/join: the caller takes the place of a name in the group, with its costs. 404 for
 * a link that does not work, 409 when somebody with an account already has that place. Someone who is
 * in the group already is answered with it, whichever name they chose.
 */
export const JoinSplitGroupRequest = z.strictObject({ token: SplitLinkToken, personId: SentId });
export type JoinSplitGroupRequest = z.infer<typeof JoinSplitGroupRequest>;
export const JoinSplitGroupResponse = z.strictObject({ groupId: Uuid });
export type JoinSplitGroupResponse = z.infer<typeof JoinSplitGroupResponse>;
