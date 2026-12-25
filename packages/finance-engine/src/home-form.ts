/**
 * The combined home form (owner, 10 December 2026: "Two rows, one form"). A home and its mortgage
 * stay two stored rows, the Property row and the Mortgage row linked to it, and the Accounts lists
 * keep both, but adding or editing either opens this one form for the pair. Shared by web's
 * Accounts dialog and the mobile account form, so both read and send the same.
 *
 * Every field rule comes from the account form (`account-form.ts`): each side is turned into an
 * ordinary account form state and sent by `accountFormToSend`, so the sign rule, the changed-fields
 * rule and the share rule are the ones every other account follows.
 */

import {
  accountFieldsFromValues,
  accountFormFromSaved,
  accountFormToSend,
  newAccountForm,
} from "./account-form.js";
import type { AccountFormFields, AccountFormState, SavedAccountForForm } from "./account-form.js";
import { isBuyToLetAccount } from "./buy-to-let.js";
import { DEFAULT_JOINT_SHARE_PERCENT } from "./joint-share.js";
import type { AccountOwnership } from "./joint-share.js";

// ---------------------------------------------------------------------------------------------
// Words, shared by web and mobile
// ---------------------------------------------------------------------------------------------

/** The add form's one entry for a home or property, with or without a mortgage. */
export const HOME_FORM_TYPE = "Property";
export const HOME_FORM_TYPE_LABEL = "Home or property";
/** The name a new mortgage starts with, which the person can change. */
export const DEFAULT_MORTGAGE_NAME = "Mortgage";
/** The name a property added to a saved mortgage starts with. */
export const DEFAULT_HOME_NAME = "Home";

export const HOME_FORM_COPY = {
  sections: {
    about: "About the property",
    worth: "What it is worth",
    ownership: "Who it belongs to",
    mortgage: "Mortgage",
  },
  name: "Name",
  kind: "Home or rental",
  value: "What it is worth (optional)",
  valueHint: "Your own figure for the whole property.",
  noValueNote:
    "With no value typed, the mortgage is saved on its own. Add the value later to link them.",
  hasMortgage: "There is a mortgage on it",
  mortgageName: "Mortgage name",
  owed: "Amount owed",
  rate: "Interest rate (optional)",
  monthly: "Monthly payment (optional)",
  repaid: "How it is repaid (optional)",
  yearsLeft: "Years left (optional)",
  months: "Months",
  fixedRateEnds: "Fixed rate ends (optional)",
  whichProperty: "Which property is this mortgage on",
  whichMortgage: "Which mortgage is on it",
  notLinked: "Not linked",
  propertyShare: "The property",
  mortgageShare: "The mortgage",
  sharesDiffer:
    "The property and the mortgage are held in different shares, so each keeps its own. Change either here.",
  deleteMortgage: "Delete the mortgage",
  deleteMortgageBody:
    "Its balance history will be deleted too. The property stays. This cannot be undone. To keep the history, close the account instead.",
  deleteMortgageConfirm: "Delete mortgage",
  nameRequired: "Enter a name",
} as const;

// ---------------------------------------------------------------------------------------------
// The pair
// ---------------------------------------------------------------------------------------------

/** A saved account the form can open, as the accounts read lists it. */
export type HomePairAccount = SavedAccountForForm & { id: string; updatedAt?: string | null };

/** The two rows the form edits. Either may be missing: a home owned outright, or a mortgage alone. */
export interface HomePair {
  property: HomePairAccount | null;
  mortgage: HomePairAccount | null;
  /**
   * Any other mortgages linked to the same property. The form edits `mortgage` only and names
   * these (each is edited from its own row), but a kind change reaches them too, and deleting the
   * property deletes them with it, named in the confirmation. Absent when there are none.
   */
  otherMortgages?: ReadonlyArray<HomePairAccount>;
}

/** Whether a saved account opens the combined form. */
export const isHomeFormAccountType = (type: string | null | undefined): boolean =>
  type === "Property" || type === "Mortgage";

const isRentalKind = (account: { name?: string | null; accountSubtype?: string | null }) =>
  isBuyToLetAccount(account);

/** A property fits a mortgage when their kinds agree, or the property has no kind saved. */
const propertyFits = (property: HomePairAccount, mortgage: HomePairAccount): boolean =>
  !property.accountSubtype || isRentalKind(property) === isRentalKind(mortgage);

/** Properties no mortgage but `except` is linked to. */
const freeProperties = (
  accounts: ReadonlyArray<HomePairAccount>,
  except?: string,
): Array<HomePairAccount> => {
  const taken = new Set(
    accounts.flatMap((a) =>
      a.type === "Mortgage" && a.id !== except && a.linkedAccountId ? [a.linkedAccountId] : [],
    ),
  );
  return accounts.filter((a) => a.type === "Property" && !taken.has(a.id));
};

const unlinkedMortgages = (accounts: ReadonlyArray<HomePairAccount>): Array<HomePairAccount> =>
  accounts.filter((a) => a.type === "Mortgage" && !a.linkedAccountId);

/** What the link select offers: properties for an unlinked mortgage, mortgages for a property. */
export interface HomePairChoices {
  /** Which side the select chooses, or null when the pair is linked and nothing is offered. */
  side: "property" | "mortgage" | null;
  options: Array<{ id: string; name: string }>;
}

/**
 * The choices for the row the form opened on. An unlinked mortgage lists the properties of its
 * kind (or with no kind) that no other mortgage is on; a property with no mortgage linked to it
 * lists the mortgages linked to nothing. A linked pair offers nothing.
 */
export function homePairChoices(
  opened: HomePairAccount,
  accounts: ReadonlyArray<HomePairAccount>,
): HomePairChoices {
  if (opened.type === "Mortgage") {
    if (opened.linkedAccountId && accounts.some((a) => a.id === opened.linkedAccountId)) {
      return { side: null, options: [] };
    }
    return {
      side: "property",
      options: freeProperties(accounts, opened.id)
        .filter((p) => propertyFits(p, opened))
        .map((p) => ({ id: p.id, name: p.name ?? "" })),
    };
  }
  if (accounts.some((a) => a.type === "Mortgage" && a.linkedAccountId === opened.id)) {
    return { side: null, options: [] };
  }
  return {
    side: "mortgage",
    options: unlinkedMortgages(accounts)
      .filter((m) => propertyFits(opened, m))
      .map((m) => ({ id: m.id, name: m.name ?? "" })),
  };
}

/** The mortgages linked to a property, in the accounts list's order. */
const mortgagesOn = (
  propertyId: string,
  accounts: ReadonlyArray<HomePairAccount>,
): Array<HomePairAccount> =>
  accounts.filter((a) => a.type === "Mortgage" && a.linkedAccountId === propertyId);

const withOthers = (
  property: HomePairAccount,
  mortgage: HomePairAccount | null,
  others: ReadonlyArray<HomePairAccount>,
): HomePair =>
  others.length > 0 ? { property, mortgage, otherMortgages: others } : { property, mortgage };

/**
 * The pair the edit form opens with for a saved Property or Mortgage row. Only the saved link
 * pairs rows: an unlinked row opens alone, with the link select (`homePairChoices`) showing "Not
 * linked", so an unchanged save never links rows and the form's Delete never removes a row the
 * person did not link. A property with several mortgages opens on the first (or the one opened),
 * the others named in `otherMortgages`.
 */
export function homePairFor(
  opened: HomePairAccount,
  accounts: ReadonlyArray<HomePairAccount>,
): HomePair {
  if (opened.type === "Mortgage") {
    const linked = opened.linkedAccountId
      ? accounts.find((a) => a.id === opened.linkedAccountId && a.type === "Property")
      : undefined;
    if (!linked) {
      return { property: null, mortgage: opened };
    }
    const others = mortgagesOn(linked.id, accounts).filter((m) => m.id !== opened.id);
    return withOthers(linked, opened, others);
  }
  const [first, ...others] = mortgagesOn(opened.id, accounts);
  return withOthers(opened, first ?? null, others);
}

/** "A", "A and B", "A, B and C". */
const listOf = (names: ReadonlyArray<string>): string =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

/** The line naming the other mortgages on the property, or null when there are none. */
export function otherMortgagesNote(pair: HomePair): string | null {
  const others = pair.otherMortgages ?? [];
  if (others.length === 0) {
    return null;
  }
  const names = listOf(others.map((m) => m.name || "A mortgage"));
  return others.length === 1
    ? `${names} is also on this property. Edit it from its own row.`
    : `${names} are also on this property. Edit each from its own row.`;
}

/** The pair after the person picks from the link select ("" for not linked). */
export function homePairChoose(
  opened: HomePairAccount,
  accounts: ReadonlyArray<HomePairAccount>,
  chosenId: string,
): HomePair {
  const chosen = chosenId ? (accounts.find((a) => a.id === chosenId) ?? null) : null;
  return opened.type === "Mortgage"
    ? { property: chosen, mortgage: opened }
    : { property: opened, mortgage: chosen };
}

/** Whether a save of this form adds a row to a saved one, or links two. */
const addsOrLinks = ({ property, mortgage }: HomePair, current: HomeFormState): boolean =>
  (!mortgage && current.hasMortgage) ||
  (!property && valueAboveZero(current.value) !== null) ||
  (property !== null && mortgage !== null && mortgage.linkedAccountId !== property.id);

/**
 * The rows the next save is sent with, or null when the form has to be opened again
 * (homePairReloaded). `refused`: the last save was refused as changed somewhere else.
 * `refusedBefore`: an earlier one was, since the form opened. After any other failure the rows stay
 * as they are, so a retry is the same request and one that did save is replayed; a row that could
 * not be added after the refusal still cannot be.
 */
export function homePairToSave(input: {
  pair: HomePair;
  accounts: ReadonlyArray<HomePairAccount>;
  current: HomeFormState;
  refused: boolean;
  refusedBefore: boolean;
  /** An earlier save of another pair, chosen before this one, was never heard to land or not. */
  unsettled: boolean;
}): HomePair | null {
  const { pair, accounts, current, refused, refusedBefore, unsettled } = input;
  if (refused && unsettled) {
    // That save may be what changed the rows, and this form opened on them as they were before it.
    return null;
  }
  if (refused) {
    return homePairReloaded(pair, accounts, current);
  }
  return refusedBefore && addsOrLinks(pair, current) ? null : pair;
}

/**
 * The pair after a save was refused because a row changed somewhere else: the same rows as read
 * again, so the next save sends their versions. The form still compares with what it opened with,
 * so only what the person changed is sent (the term's years and months count as one field).
 *
 * Null when the form has to be opened again, as saving again could be wrong without showing it:
 *
 * - it adds a row to a saved one, or links two. What changed may be that very row, added by an
 *   earlier try that did save or on another device, so a second save could add it twice; and the
 *   new row would take the kind and ownership the home had when the form opened;
 * - the link was moved elsewhere, which a save could move back;
 * - a row is no longer there.
 */
function homePairReloaded(
  pair: HomePair,
  accounts: ReadonlyArray<HomePairAccount>,
  current: HomeFormState,
): HomePair | null {
  if (addsOrLinks(pair, current)) {
    return null;
  }
  const read = (row: HomePairAccount | null) =>
    row && (accounts.find((a) => a.id === row.id) ?? null);
  const property = read(pair.property);
  const mortgage = read(pair.mortgage);
  if ((pair.property && !property) || (pair.mortgage && !mortgage)) {
    return null;
  }
  if ((mortgage?.linkedAccountId ?? null) !== (pair.mortgage?.linkedAccountId ?? null)) {
    return null;
  }
  return property
    ? withOthers(
        property,
        mortgage,
        mortgagesOn(property.id, accounts).filter((m) => m.id !== mortgage?.id),
      )
    : { property, mortgage };
}

// ---------------------------------------------------------------------------------------------
// The form's state
// ---------------------------------------------------------------------------------------------

export type HomeKind = "" | "home" | "rental";

/** Every field the combined form holds, as typed. Money is shown positive (owed, for the mortgage). */
export interface HomeFormState {
  /** The property's name. */
  name: string;
  /** Home or rental. The mortgage's kind follows it (residential or buy to let). */
  kind: HomeKind;
  /** What the whole property is worth. */
  value: string;
  /** The shared ownership and share, or the property's when the two differ. */
  ownership: AccountOwnership;
  sharePercent: number | null;
  /**
   * A saved pair whose ownership or share differ (decision 14 option B): both are kept and shown,
   * never overwritten. False on a new pair, which takes one ownership for both.
   */
  splitOwnership: boolean;
  mortgageOwnership: AccountOwnership;
  mortgageSharePercent: number | null;
  /**
   * They already owned it before they added it (`AccountFormState.heldBefore`): one answer for a
   * new home and its mortgage, or the property's when each keeps its own.
   */
  heldBefore: boolean;
  /**
   * Each side keeps its own answer: a saved pair whose answers differ, or a saved side the form can
   * add the other to, since a home owned for years can have a new mortgage.
   */
  splitHeldBefore: boolean;
  mortgageHeldBefore: boolean;
  /** The switch "There is a mortgage on it". */
  hasMortgage: boolean;
  mortgageName: string;
  owed: string;
  interestRate: string;
  monthlyPayment: string;
  repaymentType: string;
  termYears: string;
  termExtraMonths: string;
  fixedRateEndDate: string;
}

/** What the add form may open with. */
export interface HomeFormPrefill {
  name?: string;
  kind?: HomeKind;
  ownership?: AccountOwnership;
  sharePercent?: number | null;
  hasMortgage?: boolean;
}

/** The mortgage kind that follows the property's. */
export const mortgageKindFor = (kind: HomeKind): string =>
  kind === "rental" ? "btl_mortgage" : kind === "home" ? "residential_mortgage" : "";

const kindOf = (pair: HomePair): HomeKind => {
  const subtype = pair.property?.accountSubtype;
  if (subtype === "home" || subtype === "rental") {
    return subtype;
  }
  const mortgage = pair.mortgage;
  if (!mortgage) {
    return "";
  }
  if (isRentalKind(mortgage)) {
    return "rental";
  }
  return mortgage.accountSubtype === "residential_mortgage" ? "home" : "";
};

const sameOwnership = (a: HomePairAccount, b: HomePairAccount): boolean => {
  const aJoint = a.ownership === "joint";
  const bJoint = b.ownership === "joint";
  if (aJoint !== bJoint) {
    return false;
  }
  return !aJoint || (a.sharePercent ?? null) === (b.sharePercent ?? null);
};

/** The add form's state. */
export function newHomeForm(prefill: HomeFormPrefill = {}): HomeFormState {
  const ownership: AccountOwnership = prefill.ownership === "joint" ? "joint" : "sole";
  const share = prefill.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT;
  return {
    name: prefill.name ?? "",
    kind: prefill.kind ?? "home",
    value: "",
    ownership,
    sharePercent: share,
    splitOwnership: false,
    mortgageOwnership: ownership,
    mortgageSharePercent: share,
    heldBefore: true,
    splitHeldBefore: false,
    mortgageHeldBefore: true,
    hasMortgage: prefill.hasMortgage ?? false,
    mortgageName: DEFAULT_MORTGAGE_NAME,
    owed: "",
    interestRate: "",
    monthlyPayment: "",
    repaymentType: "",
    termYears: "",
    termExtraMonths: "",
    fixedRateEndDate: "",
  };
}

/** The edit form's state for a saved pair (or one row of it). */
export function homeFormFromPair(pair: HomePair): HomeFormState {
  const { property, mortgage } = pair;
  const p = property ? accountFormFromSaved(property) : null;
  const m = mortgage ? accountFormFromSaved(mortgage) : null;
  const shared = p ?? m;
  const split = Boolean(property && mortgage && !sameOwnership(property, mortgage));
  return {
    name: p ? p.name : DEFAULT_HOME_NAME,
    kind: kindOf(pair),
    value: p ? p.balance : "",
    ownership: shared?.ownership ?? "sole",
    sharePercent: shared?.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT,
    splitOwnership: split,
    mortgageOwnership: m?.ownership ?? shared?.ownership ?? "sole",
    mortgageSharePercent: m?.sharePercent ?? shared?.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT,
    // As the account form reads a saved row; a side still to be added starts as already held.
    heldBefore: p === null || p.heldBefore === true,
    splitHeldBefore:
      p === null || m === null || (p.heldBefore === true) !== (m.heldBefore === true),
    mortgageHeldBefore: m === null || m.heldBefore === true,
    hasMortgage: m !== null,
    mortgageName: m ? m.name : DEFAULT_MORTGAGE_NAME,
    owed: m?.balance ?? "",
    interestRate: m?.interestRate ?? "",
    monthlyPayment: m?.monthlyContribution ?? "",
    repaymentType: m?.repaymentType ?? "",
    termYears: m?.termYears ?? "",
    termExtraMonths: m?.termExtraMonths ?? "",
    fixedRateEndDate: m?.fixedRateEndDate ?? "",
  };
}

/** The property side as an ordinary account form. */
const propertySide = (s: HomeFormState): AccountFormState => ({
  ...newAccountForm({}),
  name: s.name,
  type: "Property",
  accountSubtype: s.kind,
  balance: s.value,
  ownership: s.ownership,
  sharePercent: s.sharePercent,
  heldBefore: s.heldBefore,
});

/** The mortgage side as an ordinary account form; its kind follows the property's. */
const mortgageSide = (s: HomeFormState): AccountFormState => ({
  ...newAccountForm({}),
  name: s.mortgageName,
  type: "Mortgage",
  accountSubtype: mortgageKindFor(s.kind),
  balance: s.owed,
  interestRate: s.interestRate,
  monthlyContribution: s.monthlyPayment,
  repaymentType: s.repaymentType,
  termYears: s.termYears,
  termExtraMonths: s.termExtraMonths,
  fixedRateEndDate: s.fixedRateEndDate,
  ownership: s.splitOwnership ? s.mortgageOwnership : s.ownership,
  sharePercent: s.splitOwnership ? s.mortgageSharePercent : s.sharePercent,
  heldBefore: s.splitHeldBefore ? s.mortgageHeldBefore : s.heldBefore,
});

/** A typed value above 0: only then is a property added with the mortgage. */
const valueAboveZero = (value: string): number | null => {
  const n = Number(value);
  return value.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * The typed amount owed as the equity line takes it: empty, not a number or below 0 counts as no
 * mortgage balance, so a stray minus never adds to the equity.
 */
export function homeEquityOwed(owed: string): number | null {
  const n = Number(owed);
  return owed.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
}

/** Whether this state saves a property row: a saved one, a typed value, or no mortgage at all. */
export const homeFormSavesProperty = (pair: HomePair, s: HomeFormState): boolean =>
  pair.property !== null || !s.hasMortgage || valueAboveZero(s.value) !== null;

/** What the form asks to be fixed before it saves, by field. */
export function homeFormProblems(
  pair: HomePair,
  s: HomeFormState,
): Partial<Record<"name" | "mortgageName", string>> {
  const problems: Partial<Record<"name" | "mortgageName", string>> = {};
  if (homeFormSavesProperty(pair, s) && s.name.trim() === "") {
    problems.name = HOME_FORM_COPY.nameRequired;
  }
  if (s.hasMortgage && s.mortgageName.trim() === "") {
    problems.mortgageName = HOME_FORM_COPY.nameRequired;
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// The request a save makes
// ---------------------------------------------------------------------------------------------

/** One side of `POST /accounts/home-pair`: a saved row's changes, or a new row (no `accountId`). */
/** The fields one side sends: the account form's fields and its name, never its type or link. */
export type HomeSideFields = Omit<AccountFormFields, "linkedAccountId"> & { name?: string };

/** The account form's values as sent, by field key. */
type SentValues = Record<string, string>;

export interface HomePairSide {
  accountId?: string;
  expectedUpdatedAt?: string;
  fields: HomeSideFields;
}

export interface HomePairBody {
  property?: HomePairSide;
  mortgage?: HomePairSide;
  /** The property's other mortgages, given the new kind when the kind changes. */
  otherMortgages?: Array<HomePairSide & { accountId: string }>;
}

export type HomeFormRequest =
  | { kind: "none" }
  /**
   * `POST /accounts/home-pair`: the changes to saved rows and any new row, in one transaction. The
   * one route for every save, so one Idempotency-Key covers whatever the form sends
   * (`saveHomeForm`): the backend remembers keys by route.
   */
  | { kind: "savePair"; body: HomePairBody };

/** The fields to send for one side, read back as the backend takes them (name, never type). */
const fieldsOf = (sent: SentValues): HomeSideFields => {
  const get = (key: string): string | null => (key in sent ? (sent[key] ?? null) : null);
  const { linkedAccountId: _link, ...fields } = accountFieldsFromValues(get);
  const name = get("name");
  return name === null ? fields : { name, ...fields };
};

const toAdd = (side: AccountFormState): HomeSideFields =>
  fieldsOf(accountFormToSend({ editing: false, opened: side, current: side, linkedAccountId: "" }));

const toEdit = (opened: AccountFormState, current: AccountFormState): HomeSideFields =>
  fieldsOf(accountFormToSend({ editing: true, opened, current, linkedAccountId: "" }));

const version = (account: HomePairAccount): { expectedUpdatedAt?: string } =>
  account.updatedAt ? { expectedUpdatedAt: account.updatedAt } : {};

/**
 * What a save sends. Adding: no mortgage adds the property; a mortgage with a value above 0 adds
 * both, linked; a mortgage with no value adds the mortgage alone, unlinked, as the mortgage form
 * did before. Editing: each saved row sends only what changed, a row the form adds is new, and a
 * pair that is not linked yet (a choice from the link select) gets linked. Nothing to do is
 * "none". A saved mortgage is never removed here: deleting it is its own confirmed action.
 */
export function homeFormRequest(input: {
  pair: HomePair;
  opened: HomeFormState;
  current: HomeFormState;
}): HomeFormRequest {
  const { pair, opened, current } = input;
  let property: HomePairSide | undefined;
  if (pair.property) {
    property = {
      accountId: pair.property.id,
      ...version(pair.property),
      fields: toEdit(propertySide(opened), propertySide(current)),
    };
  } else if (homeFormSavesProperty(pair, current)) {
    property = { fields: toAdd(propertySide(current)) };
  }

  let mortgage: HomePairSide | undefined;
  if (pair.mortgage) {
    mortgage = {
      accountId: pair.mortgage.id,
      ...version(pair.mortgage),
      fields: toEdit(mortgageSide(opened), mortgageSide(current)),
    };
  } else if (current.hasMortgage) {
    mortgage = { fields: toAdd(mortgageSide(current)) };
  }

  const needsLink =
    property !== undefined &&
    mortgage !== undefined &&
    (!property.accountId ||
      !mortgage.accountId ||
      pair.mortgage?.linkedAccountId !== pair.property?.id);
  const changes = (side: HomePairSide | undefined): boolean =>
    side !== undefined && (!side.accountId || Object.keys(side.fields).length > 0);
  // A kind change reaches every mortgage on the property, not only the one the form edits.
  const kind = mortgageKindFor(current.kind);
  const otherMortgages =
    pair.property && mortgageKindFor(opened.kind) !== kind
      ? (pair.otherMortgages ?? [])
          .filter((m) => (m.accountSubtype ?? "") !== kind)
          .map((m) => ({ accountId: m.id, ...version(m), fields: { accountSubtype: kind } }))
      : [];
  if (!needsLink && !changes(property) && !changes(mortgage) && otherMortgages.length === 0) {
    return { kind: "none" };
  }
  const body: HomePairBody = {};
  if (property && (needsLink || changes(property))) {
    body.property = property;
  }
  if (mortgage && (needsLink || changes(mortgage))) {
    body.mortgage = mortgage;
  }
  if (otherMortgages.length > 0) {
    // The backend checks each is on this property, so the property side is always sent with them.
    body.property = property ?? { accountId: pair.property?.id ?? "", fields: {} };
    body.otherMortgages = otherMortgages;
  }
  return { kind: "savePair", body };
}

// ---------------------------------------------------------------------------------------------
// Sections and delete
// ---------------------------------------------------------------------------------------------

export type HomeFormSectionId = "about" | "worth" | "ownership" | "mortgage";

/** The combined form's titled groups, in order; ownership only where the form shows it. */
export function homeFormSections(input: {
  showsOwnership: boolean;
}): Array<{ id: HomeFormSectionId; heading: string }> {
  const h = HOME_FORM_COPY.sections;
  return [
    { id: "about", heading: h.about },
    { id: "worth", heading: h.worth },
    ...(input.showsOwnership ? [{ id: "ownership" as const, heading: h.ownership }] : []),
    { id: "mortgage", heading: h.mortgage },
  ];
}

/** What the form's Delete removes, and the confirmation's words, naming each row. */
export interface HomeDeletePlan {
  propertyId?: string;
  /** Every mortgage deleted: with a property, all of those linked to it. */
  mortgageIds: Array<string>;
  title: string;
  body: string;
  confirmLabel: string;
}

const nameOf = (a: HomePairAccount, fallback: string): string => a.name || fallback;

const COUNT_WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const countWord = (n: number): string => COUNT_WORDS[n] ?? String(n);

/**
 * The form's Delete: the row it opened alone, or the property with every mortgage linked to it,
 * in one transaction. Every row it deletes is named in the question, so nothing goes unnamed.
 */
export function homeDeletePlan(pair: HomePair): HomeDeletePlan | null {
  const { property, mortgage } = pair;
  if (property) {
    const mortgages = [...(mortgage ? [mortgage] : []), ...(pair.otherMortgages ?? [])];
    const p = nameOf(property, "the property");
    if (mortgages.length === 0) {
      return {
        propertyId: property.id,
        mortgageIds: [],
        title: `Delete ${p}?`,
        body: "Its balance history will be deleted too. This cannot be undone. To keep the history, close the account instead.",
        confirmLabel: `Delete ${p}`,
      };
    }
    const rows = 1 + mortgages.length;
    return {
      propertyId: property.id,
      mortgageIds: mortgages.map((m) => m.id),
      title: `Delete ${listOf([p, ...mortgages.map((m) => nameOf(m, "the mortgage"))])}?`,
      body:
        rows === 2
          ? "Both balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead."
          : `All ${countWord(rows)} balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.`,
      confirmLabel: rows === 2 ? "Delete both" : `Delete all ${countWord(rows)}`,
    };
  }
  if (mortgage) {
    const m = nameOf(mortgage, "the mortgage");
    return {
      mortgageIds: [mortgage.id],
      title: `Delete ${m}?`,
      body: "Its balance history will be deleted too. This cannot be undone. To keep the history, close the account instead.",
      confirmLabel: `Delete ${m}`,
    };
  }
  return null;
}

/** The "Delete the mortgage" confirmation's title, naming it. */
export const deleteMortgageTitle = (mortgage: HomePairAccount): string =>
  `Delete ${mortgage.name || "the mortgage"}?`;
