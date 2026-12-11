import {
  AgentUpdateProfileFinanceRequest,
  etagFor,
  parseEtag,
  PROFILE_FINANCE_FIELDS,
  UpdateProfileRequest,
} from "@flump/api-contract";
import type { ProfileFinanceField } from "@flump/api-contract";
import type { EntityManager, FindOptionsSelect } from "typeorm";
import { z } from "zod";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { updateProfileIn } from "./profile-writes";

/**
 * The financial details on the user's profile (`PROFILE_FINANCE_FIELDS`): one profile per user,
 * edit only, with no target id (staging keys it on the user). Only those fields are ever read
 * into a change set: never a name, the email, the picture or any preference.
 *
 * A Student Loan account edit in the same change set can give the profile the account's plan
 * (PP-7, account-change.handler.ts), which moves the profile's version. Profile changes are
 * applied after account changes (commitOrder), and the account edit reports the profile as a
 * record it saved again (MovedRecord), so the profile edit is claimed at the version that write
 * left, and its undo puts back the values the profile had just before it (the account's plan),
 * which the account edit's own undo then takes out.
 */

type Edit = z.infer<typeof AgentUpdateProfileFinanceRequest>;

/** An edit's undo data: the changed fields as they were, through the form's own field rules. */
const ProfileUndoSnapshot = UpdateProfileRequest.pick({
  birthYear: true,
  employmentType: true,
  annualSalary: true,
  monthlyTakeHome: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  taxRegion: true,
  studentLoanPlans: true,
  monthlyHousingCost: true,
} satisfies Record<ProfileFinanceField, true>);

/** The profile never has a delete, so no delete snapshot is ever taken; this refuses anything. */
const NoSnapshot = z.never();

const MONEY_FIELDS: ReadonlySet<string> = new Set([
  "annualSalary",
  "monthlyTakeHome",
  "monthlyHousingCost",
]);
const NUMBER_FIELDS: ReadonlySet<string> = new Set(["pensionPercent", "pensionEmployerPercent"]);

/** The columns read for a change set: the financial fields and the version, nothing else. */
const SELECT = Object.fromEntries(
  [...PROFILE_FINANCE_FIELDS, "id", "updatedAt"].map((key) => [key, true]),
) as FindOptionsSelect<UserProfile>;

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/** The financial fields of a profile row as JSON (decimals as numbers, plans as a list). */
function toPrior(row: UserProfile): JsonObject {
  return {
    birthYear: row.birthYear ?? null,
    employmentType: row.employmentType ?? null,
    annualSalary: numberOrNull(row.annualSalary),
    monthlyTakeHome: numberOrNull(row.monthlyTakeHome),
    pensionPercent: numberOrNull(row.pensionPercent),
    pensionEmployerPercent: numberOrNull(row.pensionEmployerPercent),
    isSalarySacrifice: row.isSalarySacrifice ?? null,
    isSalarySacrificeEmployerNi: Boolean(row.isSalarySacrificeEmployerNi),
    taxRegion: row.taxRegion ?? null,
    studentLoanPlans: row.studentLoanPlans ? [...row.studentLoanPlans] : null,
    monthlyHousingCost: numberOrNull(row.monthlyHousingCost),
  };
}

const sameValue = (a: JsonValue | undefined, b: JsonValue | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const isJsonObject = (value: JsonValue | undefined): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The profile's financial fields as stored, or null when the user has no profile row yet. */
async function storedProfile(em: EntityManager, userId: string): Promise<UserProfile | null> {
  return em.getRepository(UserProfile).findOne({ where: { userId }, select: SELECT });
}

/**
 * Student loan plans as the review shows them: the plan codes in a line, NONE for "no student
 * loan" (an empty list), null when not answered. The page names each code as Settings does.
 */
const plansValue = (value: JsonValue | undefined): ReviewValue => {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.length === 0 ? "NONE" : value.map(String).join(",");
};

function reviewValue(name: string, value: JsonValue | undefined): ReviewValue {
  if (name === "studentLoanPlans") {
    return plansValue(value);
  }
  // A year is shown as it is written (1985), never with a thousands separator.
  if (name === "birthYear") {
    return typeof value === "number" ? String(value) : null;
  }
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : null;
}

const formatOf = (name: string): ReviewField["format"] =>
  MONEY_FIELDS.has(name) ? "money" : NUMBER_FIELDS.has(name) ? "number" : "text";

/** The edited fields, in the order of PROFILE_FINANCE_FIELDS. */
const editedKeys = (fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>) =>
  PROFILE_FINANCE_FIELDS.filter((key) => fields[key] !== undefined);

/**
 * The fields the write changes besides those sent: a salary saved without a take-home figure
 * clears the take-home figure (a saved salary always wins, UserProfileService slice 6).
 */
function derivedKeys(
  fields: Readonly<Partial<Record<ProfileFinanceField, JsonValue>>>,
): Array<ProfileFinanceField> {
  return fields.annualSalary !== undefined && fields.monthlyTakeHome === undefined
    ? ["monthlyTakeHome"]
    : [];
}

export const profileFinanceHandler: ChangeHandler<never, Edit, never> = {
  kind: "profile_finance",
  shortIdKind: null,
  singleton: true,
  // After the account changes: a Student Loan account edit can give the profile its plan, and
  // reports that write (MovedRecord), so the profile edit is claimed at the version it left.
  commitOrder: 1,
  actions: ["edit"],
  addSchema: null,
  editSchema: AgentUpdateProfileFinanceRequest,
  snapshotSchema: NoSnapshot,

  async listIds() {
    return [];
  },

  async loadForStage(em, userId, targetId) {
    // Keyed on the user, never on an id from the agent.
    if (targetId !== userId) {
      return null;
    }
    // The profile row is created on the user's first read of their profile; a user without one
    // has nothing for an edit to be checked against.
    const row = await storedProfile(em, userId);
    return row ? { etag: etagFor(row.updatedAt), prior: toPrior(row) } : null;
  },

  async checkFields(_em, _userId, change) {
    if (change.action !== "edit") {
      return null;
    }
    const { fields, prior } = change;
    // The pension details form: the employer adds its National Insurance only with salary
    // sacrifice (unticking salary sacrifice unticks it). Checked only when the edit sends one of
    // the two, so an edit of another field never fails on a pair saved before this rule.
    const pensionMethod =
      fields.isSalarySacrifice !== undefined || fields.isSalarySacrificeEmployerNi !== undefined;
    const sacrifice =
      fields.isSalarySacrifice !== undefined ? fields.isSalarySacrifice : prior.isSalarySacrifice;
    const employerNi =
      fields.isSalarySacrificeEmployerNi !== undefined
        ? fields.isSalarySacrificeEmployerNi
        : prior.isSalarySacrificeEmployerNi;
    if (pensionMethod && employerNi === true && sacrifice !== true) {
      return { field: "isSalarySacrificeEmployerNi" };
    }
    // The profile's own rule: a year of birth no later than this year (the schema allows 2100).
    if (typeof fields.birthYear === "number" && fields.birthYear > new Date().getUTCFullYear()) {
      return { field: "birthYear" };
    }
    return null;
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd() {
    throw new Error("The profile has no add");
  },

  async applyEdit(em, userId, _id, fields, expected) {
    const written = await updateProfileIn(em, userId, fields, expected);
    return {
      updatedAt: written.saved.updatedAt,
      undo: { before: toPrior(written.before), after: toPrior(written.saved) },
    };
  },

  editSnapshot(prior, edited, applied) {
    // The values just before the write: the claim came first, and an account edit earlier in the
    // same commit may have given the profile a student loan plan since staging. Every field the
    // write changed is kept, the take-home figure a salary cleared included, so the undo puts
    // the profile back exactly.
    const before = isJsonObject(applied?.before) ? applied.before : prior;
    const after = isJsonObject(applied?.after) ? applied.after : null;
    const keys = new Set<ProfileFinanceField>(editedKeys(edited));
    for (const key of PROFILE_FINANCE_FIELDS) {
      if (after && !sameValue(before[key], after[key])) {
        keys.add(key);
      }
    }
    const snapshot: JsonObject = {};
    for (const key of PROFILE_FINANCE_FIELDS) {
      if (keys.has(key)) {
        snapshot[key] = before[key] ?? null;
      }
    }
    return snapshot;
  },

  async settleUndo(em, userId, entry) {
    // Defensive: profile changes are applied last, so nothing in the commit saves the profile
    // after its edit, and versions do not move within one transaction. Were one ever to, the undo
    // checks the version the commit ended with, as the invoicing settings do.
    const row = await storedProfile(em, userId);
    const written = parseEtag(entry.writtenEtag ?? "");
    if (!row || !written || row.updatedAt.getTime() === written.getTime()) {
      return entry;
    }
    return { ...entry, writtenEtag: etagFor(row.updatedAt) };
  },

  async undoEdit(em, userId, _id, raw, expected) {
    const fields = ProfileUndoSnapshot.parse(raw);
    const written = await updateProfileIn(em, userId, fields, expected);
    return { updatedAt: written.saved.updatedAt };
  },

  async applyDelete() {
    throw new Error("The profile has no delete");
  },

  async restore() {
    return "kept";
  },

  project(change: StagedChange, current: JsonObject | null) {
    const fields = change.fields ?? {};
    const before = current ?? change.prior ?? {};
    const shown = new Set<ProfileFinanceField>([...editedKeys(fields), ...derivedKeys(fields)]);
    const rows: Array<ReviewField> = [];
    for (const name of PROFILE_FINANCE_FIELDS) {
      if (!shown.has(name)) {
        continue;
      }
      // A take-home figure the salary clears is shown only when there is one to clear.
      const after = name in fields ? fields[name] : null;
      if (!(name in fields) && reviewValue(name, before[name]) === null) {
        continue;
      }
      rows.push({
        name,
        before: reviewValue(name, before[name]),
        after: reviewValue(name, after),
        format: formatOf(name),
      });
    }
    return { title: "Your details", fields: rows };
  },
};
