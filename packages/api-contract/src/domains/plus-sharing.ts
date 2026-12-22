import { z } from "zod";
import { IsoDateTime } from "../primitives.js";
import { BillingPlan } from "./billing.js";

/**
 * Flump Plus for two (docs/audit/plans/plus-for-two-plan.md): one person pays and a second person
 * gets Plus. The two accounts share the payment and nothing else, so no answer here names the other
 * person or says anything of theirs. Nothing to do with the household feature.
 */

/** How long an unused link works. It gives the second person Plus and shows nobody's figures. */
export const PLUS_INVITATION_TTL_DAYS = 7;

/**
 * How long somebody the payer removes keeps Plus, so they can sign up themselves. Their place stays
 * taken until then: one plan never gives more than one other person Plus at a time.
 */
export const PLUS_REMOVAL_NOTICE_DAYS = 14;

/** A raw link token: 32 random bytes, base64url without padding (43 characters). */
export const PlusInvitationToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** GET /plus-sharing: the caller's own side of a plan for two, as the payer, as the second person. */
export const PlusSharingResponse = z.strictObject({
  /** The caller pays for a plan for two that is on now. */
  paysForTwo: z.boolean(),
  /**
   * The plans for two the caller's own plan for one can move to on Stripe's page
   * (POST /billing/change-to-two). Empty with no such plan, or one bought in a store.
   */
  canMoveTo: z.array(BillingPlan),
  /** The second place on the caller's plan, or null while nobody has it. Never who has it. */
  secondPerson: z
    .strictObject({
      joinedAt: IsoDateTime,
      /** When their Plus ends because the caller removed them, else null. */
      endsAt: IsoDateTime.nullable(),
    })
    .nullable(),
  /** The caller's own open link. The token itself is shown only once, when made. */
  invitation: z.strictObject({ expiresAt: IsoDateTime }).nullable(),
  /** Somebody else's plan the caller is on, or null. Never whose. */
  paidForByOther: z
    .strictObject({
      /** When the caller's place ends because the payer removed them, else null. */
      endsAt: IsoDateTime.nullable(),
    })
    .nullable(),
});
export type PlusSharingResponse = z.infer<typeof PlusSharingResponse>;

/** POST /plus-sharing/invitations takes nothing: no email or name of the second person. */
export const CreatePlusInvitationRequest = z.strictObject({});
export type CreatePlusInvitationRequest = z.infer<typeof CreatePlusInvitationRequest>;

/** POST /plus-sharing/invitations: the only response that carries the raw token, shown once. */
export const CreatePlusInvitationResponse = z.strictObject({
  token: PlusInvitationToken,
  expiresAt: IsoDateTime,
});
export type CreatePlusInvitationResponse = z.infer<typeof CreatePlusInvitationResponse>;

/** POST /plus-sharing/invitations/preview and /accept */
export const PlusInvitationTokenRequest = z.strictObject({ token: PlusInvitationToken });
export type PlusInvitationTokenRequest = z.infer<typeof PlusInvitationTokenRequest>;

/**
 * POST /plus-sharing/invitations/preview, without using the link up. Any link that cannot be used
 * (expired, used, cancelled, unknown, the caller's own, a plan that has ended) is one 410
 * `invite_unusable` that does not say which. 409 `already_on_plan_for_two` when somebody already
 * pays for the caller.
 */
export const PlusInvitationPreviewResponse = z.strictObject({
  /** The caller has Plus of their own, which joining does not cancel. */
  hasOwnPlus: z.boolean(),
});
export type PlusInvitationPreviewResponse = z.infer<typeof PlusInvitationPreviewResponse>;

/** POST /plus-sharing/invitations/accept. The same refusals as the preview. */
export const AcceptPlusInvitationResponse = z.strictObject({ status: z.literal("joined") });
export type AcceptPlusInvitationResponse = z.infer<typeof AcceptPlusInvitationResponse>;

/** POST /plus-sharing/remove (the payer) and POST /plus-sharing/leave (the second person). */
export const PlusSharingEmptyRequest = z.strictObject({});
export type PlusSharingEmptyRequest = z.infer<typeof PlusSharingEmptyRequest>;

/** Cancelling a link, removing the second person and leaving: the same answer when there was nothing to do. */
export const PlusSharingDoneResponse = z.strictObject({ success: z.literal(true) });
export type PlusSharingDoneResponse = z.infer<typeof PlusSharingDoneResponse>;
