/**
 * Flump Plus for two: one person pays, and a second person has Plus on their own account. Shown by
 * web and the phone. Neither person is ever told who the other is, so no line here has a name.
 */
import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { longDate } from "./longDate.js";

/** An instant's UK calendar date, "16 January 2027". */
const ukDate = (iso: string): string => longDate(getUkCalendarDate(new Date(iso)));

/** Choosing the plan. */
export const PLUS_FOR_TWO_CHOICE = {
  legend: "Who it is for",
  one: "Just you",
  two: "You and one other person",
  twoHint: "You pay for both. You each have your own account, and neither of you sees the other's.",
  /** Somebody who pays for one through Stripe, moving to two. */
  moveTitle: "Add one other person",
  moveHint:
    "Move to Flump Plus for two. You pay for both. You each have your own account, and neither of you sees the other's.",
  moveButton: "Continue to Stripe",
  moveFailed: "We could not open Stripe's page. Nothing has changed. Try again.",
  /** Somebody else pays, and the person could still have a plan of their own. */
  ownTitle: "Pay for your own",
  ownHint:
    "You have Flump Plus because somebody else pays. You do not need to pay. If you pay for your own as well, you keep Flump Plus when theirs ends.",
} as const;

/** The second place, under "Your plan" in Settings. */
export const PLUS_FOR_TWO = {
  title: "Flump Plus for two",
  payerDescription: "You pay. One other person can have Flump Plus on their own account.",
  memberDescription: "Somebody else pays for your Flump Plus.",
  /** Web, then the phone. */
  unavailable: "We could not load your plan for two. Reload the page to try again.",
  unavailablePhone: "We could not load your plan for two. Go back and open this page to try again.",
  /** The plan has ended, and somebody still has the second place (kept 30 days). */
  endedDescription: "Your plan for two has ended.",
  ended:
    "One other person still has a place on it, but it gives nobody Flump Plus now. If you pay for two again soon, they get it back, unless you remove them.",
  /** Before anybody joins. `days` is PLUS_INVITATION_TTL_DAYS. */
  invite: (days: number) =>
    `Make a link and give it to the other person yourself. Flump sends nothing. The link works once and for ${days} days, and whoever opens it first can take the place. They join with their own account, and neither of you sees the other's.`,
  /** The switch is off, so no new link can be made. */
  inviteClosed: "Links to a plan for two do not work at the moment, and you cannot make a new one.",
  joined: (joinedAt: string) => `One other person has had Flump Plus since ${ukDate(joinedAt)}.`,
  endsForThem: (endsAt: string) =>
    `Their place on your plan ends on ${ukDate(endsAt)}. You can add somebody else after that.`,
  seePlan: "See Flump Plus for two",
  canMove:
    "You can move to Flump Plus for two and pay for one other person. They have their own account.",
  linkFailed: "We could not make a link. Nothing has changed. Try again.",
  cancelFailed: "We could not cancel the link. Try again.",
} as const;

/** The payer taking the second place back. `days` is PLUS_REMOVAL_NOTICE_DAYS. */
export const PLUS_FOR_TWO_REMOVE = {
  button: "Remove them",
  title: "Remove the other person?",
  description: (days: number) =>
    `They keep Flump Plus from your plan for ${days} days, or until your plan ends if that is sooner. Nothing of theirs is deleted. Flump does not send them a message, but their Settings show the date. What you pay stays the same. You cannot undo this.`,
  /** With a plan that has ended, so nobody has Plus from it. */
  endedDescription: (days: number) =>
    `Their place on your plan ends within ${days} days. Nothing of theirs is deleted. Flump does not send them a message. You cannot undo this.`,
  confirm: "Remove them",
  pending: "Removing…",
  cancel: "Keep them",
  failed: "We could not remove them. Nothing has changed. Try again.",
} as const;

/** The second person, who can stop at any time. */
export const PLUS_FOR_TWO_LEAVE = {
  line: "You can leave at any time. Nothing of yours is deleted. Flump does not send them a message, but their plan shows the place is free.",
  ends: (endsAt: string) =>
    `Your Flump Plus from them stops on ${ukDate(endsAt)}. Nothing of yours is deleted.`,
  button: "Leave their plan",
  title: "Leave their plan?",
  description:
    "You leave straight away. Unless you also pay for Flump Plus yourself, you go to the free plan. Nothing of yours is deleted. To come back you would need a new link from them.",
  confirm: "Leave their plan",
  pending: "Leaving…",
  cancel: "Stay",
  failed: "We could not take you off their plan. Nothing has changed. Try again.",
} as const;

/** Opening a link somebody gave you. */
export const PLUS_FOR_TWO_JOIN = {
  title: "Get Flump Plus from somebody else's plan",
  lead: "Somebody has offered to pay for Flump Plus for you. You get it on your own account, and you pay nothing.",
  private:
    "Neither of you sees the other's account. Flump does not tell either of you who it is. The person who pays sees that somebody has joined and on what date, and later whether the place is free. They see nothing else.",
  /** `days` is PLUS_REMOVAL_NOTICE_DAYS. */
  ends: (days: number) =>
    `Your Flump Plus from their plan stops if they stop paying, change to a plan for one, delete their account or remove you. If they remove you, you keep it for ${days} days. You can leave at any time. Nothing of yours is deleted.`,
  ownPlus:
    "You already have Flump Plus of your own. Joining does not cancel it. If you pay for it, you keep paying until you cancel.",
  caution: "Only accept if somebody you know gave you this link themselves.",
  accept: "Get Flump Plus",
  accepting: "Joining…",
  notNow: "Not now",
  goToApp: "Go to the app",
} as const;

/** Why a link did not work. A dead link never says which reason. */
export const PLUS_FOR_TWO_JOIN_PROBLEM = {
  unusable: {
    title: "This link cannot be used",
    description:
      "It may have been used already, been cancelled or stopped working, or be your own. Ask the person who gave it to you for a new one.",
  },
  already: {
    title: "Somebody already pays for you",
    description: "You are on somebody else's plan. Leave it in Settings before you join another.",
  },
  busy: {
    title: "We could not check this link",
    description: "Try again later.",
  },
} as const;

/** Phone. The link's own words: web's are in its shared `InvitationLink`. */
export const PLUS_FOR_TWO_LINK = {
  make: "Make a link",
  makeNew: "Make a new link",
  share: "Share link",
  cancel: "Cancel link",
  made: (expiresAt: string) =>
    `Your link is ready. It works once and stops working on ${ukDate(expiresAt)}. It will not be shown again.`,
  open: (expiresAt: string) =>
    `Your link stops working on ${ukDate(expiresAt)}. It cannot be shown again. A new link replaces it.`,
} as const;

/** Phone. A link opens the website, so somebody using the app pastes it here instead. */
export const PLUS_FOR_TWO_PASTE = {
  line: "If somebody gave you a link to their plan, you can use it here.",
  label: "Link to their plan",
  check: "Check link",
  notALink: "That is not a link to a plan for two. Copy the whole link and try again.",
} as const;

/** Phone. The buy buttons for the plan for two; the store gives the prices. */
export const PLUS_FOR_TWO_BUY = {
  monthly: "Buy Flump Plus for two monthly",
  annual: "Buy Flump Plus for two annual",
} as const;
