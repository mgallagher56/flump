import type { BusinessAccess, BusinessPersonRole } from "@flump/api-contract";
import { BUSINESS_DETAILS } from "@flump/business-details";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { longDate } from "./longDate.js";

const ukDate = (iso: string): string => longDate(getUkCalendarDate(new Date(iso)));

export const BUSINESS_PEOPLE = {
  title: "People",
  /** The browser tab's title. */
  tab: "Business people",
  description: "See who is in the business and what part each of them has.",
  listTitle: "Who is in it",
  listDescription:
    "A person can be only a name, so you can record what they paid. Send them a link if they should see the business too.",
  you: "You",
  ownerUnnamed: "The owner",
  nameOnly: "name only",
  /** They left or were removed, and payments still name them. */
  left: "no longer in it, kept for payments they made",
  addTitle: "Add a person",
  editTitle: "Edit person",
  invite: "Invite",
  open: "Opens the person to change or remove",
  openOwnName: "Opens your name to change it",
} as const;

export const BUSINESS_ROLE: Record<BusinessAccess["role"], string> = {
  owner: "Owner",
  director: "Director or partner",
  bookkeeper: "Bookkeeper",
};

export const BUSINESS_PERSON_FORM = {
  name: "Name",
  nameHint: "The others in the business see it.",
  nameMissing: "Enter a name.",
  role: "What are they?",
  save: "Save",
  cancel: "Cancel",
  remove: "Remove",
} as const;

/** The owner's own name, which the others see. */
export const BUSINESS_OWN_NAME = {
  title: "Your name in the business",
  hint: "The others in the business see it. You need one to hand the business over.",
} as const;

export const BUSINESS_ROLE_HINT: Record<BusinessPersonRole, string> = {
  director: "They can see and change every record, and rename the business.",
  bookkeeper: "They can see and change every record.",
};

/** The days and the most people are the API contract's; the tests hold them together. */
export const BUSINESS_INVITE = {
  intro: [
    "Make a link and send it to them yourself. Whoever opens it first can join in this person's place, so send it only to them.",
    "It works once, for 7 days. They will see all of the business's records. They will not see your own money, and you will not see theirs.",
  ],
  linkFailed:
    "We could not make a link. If they had one already, it may have stopped working. Try again.",
  close: "Close",
  cancelFailed: "We could not cancel the link. It may still work. Try again.",
} as const;

export const BUSINESS_HAND_OVER = {
  open: "Hand over",
  confirm: "Hand over",
  description:
    "You become a director or partner. Only the new owner can then say who is in the business, hand it over or close it. Its receipts count towards their plan from now on.",
} as const;
export const inviteBusinessPersonTitle = (name: string) => `Invite ${name}`;
export const handOverTitle = (name: string) => `Hand the business over to ${name}?`;

export const BUSINESS_LEAVE = {
  title: "Leave the business",
  line: "You stop seeing the business. Its records stay with it.",
  open: "Leave",
  confirmTitle: "Leave this business?",
  confirm: "Leave",
  description:
    "You will no longer see it, and its records stay with it. Your name stays only on payments you made with your own money. To come back you need a new link.",
} as const;

export const BUSINESS_CLOSE = {
  title: "Close the business",
  line: "This deletes the business and all its records for everybody in it.",
  open: "Close the business",
  confirm: "Close the business",
  /** Typed to confirm it. */
  phrase: "CLOSE",
  description:
    "This deletes its costs, payments, receipts, dates and money in for everybody in it. It cannot be undone. Your own money is not touched. If you may need the records later, get a year pack from the business's Home first.",
} as const;

export const closeBusinessTitle = (name: string) => `Close ${name}?`;

export const removeBusinessPersonTitle = (name: string) => `Remove ${name}?`;
/** `joined`: they have the business in their own account. */
export const removeBusinessPersonDescription = (joined: boolean) =>
  joined
    ? "They stop seeing the business at once. What they recorded stays, and so does their name on payments they made with their own money."
    : "Any link you sent them stops working. Their name stays on payments they made with their own money.";

/** What is said under a person's name: "Bookkeeper, joined 3 Dec 2026". */
export const businessPersonLine = (person: {
  role: BusinessPersonRole;
  joinedAt?: string | null;
  invitedUntil?: string | null;
  left?: boolean;
}): string => {
  const role = BUSINESS_ROLE[person.role];
  if (person.joinedAt) {
    return `${role}, joined ${ukDate(person.joinedAt)}`;
  }
  if (person.invitedUntil) {
    return `${role}, link works until ${ukDate(person.invitedUntil)}`;
  }
  return `${role}, ${person.left ? BUSINESS_PEOPLE.left : BUSINESS_PEOPLE.nameOnly}`;
};

/** Everybody in a business, and which of them is reading. */
export interface BusinessFaces {
  ownerName: string | null;
  people: ReadonlyArray<{ id: string; name: string; left?: boolean }>;
  /** The reader's own row. Null for the owner. */
  memberId: string | null;
}

/** The name to show for a person, null being the owner. Null when it is the reader. */
export function businessPersonName(memberId: string | null, faces: BusinessFaces): string | null {
  if (memberId === faces.memberId) {
    return null;
  }
  return (
    faces.people.find(({ id }) => id === memberId)?.name ??
    faces.ownerName ??
    BUSINESS_PEOPLE.ownerUnnamed
  );
}

/** Said when figures cannot be reset, as others rely on the business. */
export const BUSINESS_HAS_PEOPLE =
  "Other people use your business. Hand it over, remove them or close the business first.";
export const BUSINESS_HAS_PEOPLE_LINK = "Go to the people in your business";

/** The same for deleting the account. */
export const DELETE_HAS_PEOPLE =
  "Other people use your business, so your account cannot be deleted yet. Hand the business over, remove them or close it first.";
/** Where the business cannot be opened, as the terms have not been agreed to. */
export const DELETE_HAS_PEOPLE_TERMS = `${DELETE_HAS_PEOPLE} To open it, agree to the terms. If you would rather not agree, email ${BUSINESS_DETAILS.supportEmail.value}.`;

/** The page a link opens. */
export const BUSINESS_JOIN = {
  title: "Join a business",
  lead: (business: string, owner: string | null) =>
    owner
      ? `${owner} has invited you to join ${business}.`
      : `You are invited to join ${business}.`,
  as: (name: string, role: BusinessPersonRole) =>
    `You would join as ${name}. ${BUSINESS_JOIN_ROLE[role]}`,
  shared:
    "The others in it see your name as the owner typed it, your role and the payments you made for the business. They never see your own money or your email address, and you never see theirs.",
  leave: "You can leave at any time. The business keeps its records.",
  caution: "Only accept if somebody you know gave you this link themselves.",
  accept: "Join the business",
  accepting: "Joining…",
  notNow: "Not now",
  goToApp: "Go to the app",
  openBusiness: "Open your business",
} as const;
const BUSINESS_JOIN_ROLE: Record<BusinessPersonRole, string> = {
  director: "You can see and change every record in it, and rename it.",
  bookkeeper: "You can see and change every record in it.",
};

/** Phone. A link opens the website, so somebody using the app pastes it here instead. */
export const BUSINESS_JOIN_PASTE = {
  open: "Join a business with a link",
  line: "If somebody gave you a link to their business, you can use it here.",
  label: "Link to their business",
  check: "Check link",
  notALink: "That is not a link to a business. Copy the whole link and try again.",
  joinFailed: "We could not join you to the business. Try again later.",
} as const;

/** Phone. Somebody in the list who was removed, or left, on another device. */
export const BUSINESS_PERSON_GONE =
  "That person was removed somewhere else, so nothing was changed.";

/** Why a link did not work. A dead link never says which reason. */
export const BUSINESS_JOIN_PROBLEM = {
  unusable: {
    title: "This link cannot be used",
    description:
      "It may have been used already, been cancelled or stopped working. Ask the person who gave it to you for a new one.",
  },
  already: {
    title: "You already have a business",
    description:
      "If you have just joined this one, it is ready to open. You can be in one business at a time, so to join another you first close yours or leave it.",
  },
  busy: { title: "We could not check this link", description: "Try again later." },
} as const;

/** Said once a save lands. */
export const BUSINESS_PEOPLE_SAVED = {
  "join-business": "You have joined the business",
  "add-person": "Person added",
  "update-person": "Person saved",
  "delete-person": "Person removed",
  "hand-over": "Business handed over",
  "leave-business": "You have left the business",
  "close-business": "Business closed",
} as const;

/** The server refused one of these. Null for any other save, whose words are in `business.ts`. */
export const businessPeopleRefusedLine = (intent: string | undefined): string | null => {
  if (intent === "add-person") {
    return "This person was not added. They may already be in the list, so check there first. You can add up to 20.";
  }
  return intent === "hand-over"
    ? "The business was not handed over. They may have left, joined another business or use a different currency from you. The page now shows the latest details."
    : null;
};
