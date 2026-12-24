import { createHash } from "node:crypto";
import { etagFor } from "@flump/api-contract";
import type { ImportMatch, ImportMatchChoice } from "@flump/api-contract";
import {
  BUDGET_HOUSING_CATEGORY,
  BUDGET_SAVINGS_CATEGORY,
  budgetRowMonthly,
  DEBT_CATEGORY,
  isBuyToLetAccount,
  netWorthBasisFromProfile,
  PortfolioSnapshot,
  SET_UP_ACCOUNTS,
  SET_UP_BUDGET_LINES,
} from "@flump/finance-engine";
import { ConflictException } from "@nestjs/common";
import { IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { priorForEdit } from "../../changes/change-handler";
import { handlerFor } from "../../changes/change-registry";
import type { ChangeHandlers } from "../../changes/change-registry";
import { parseRows } from "../../common/parse-rows";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import type {
  JsonObject,
  StagedAccount,
  StagedBalance,
  StagedChange,
} from "../../entities/import-batch.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { storedBalance } from "../snapshots/stored-balance";
import { suggestAccount } from "./import-helpers";
import { latestBalances } from "./staged-accounts";

type AccountMatchKey = keyof typeof SET_UP_ACCOUNTS;
type MatchId = AccountMatchKey | "take_home" | "housing" | "living";

const ACCOUNT_MATCHES: ReadonlyArray<{
  id: AccountMatchKey;
  covers: ReadonlySet<string>;
  isOne?: true;
}> = [
  { id: "cash", covers: new Set(["Saving"]) },
  { id: "pension", covers: new Set(["Pension"]) },
  { id: "mortgage", covers: new Set(["Mortgage"]), isOne: true },
  { id: "home", covers: new Set(["Property"]), isOne: true },
  { id: "debts", covers: new Set(["Credit Card", "Loan", "Owed"]) },
];

const PAY_NAME = /\b(salary|wages?|pay|payroll|take[- ]?home|net income)\b/i;
const HOUSING_NAME = /\b(rent|mortgage|housing|housekeeping|board|household contribution)\b/i;
const HOUSING_LINES: ReadonlySet<string> = new Set([
  SET_UP_BUDGET_LINES.rent.name,
  SET_UP_BUDGET_LINES.mortgagePayment.name,
  SET_UP_BUDGET_LINES.household.name,
]);

export interface MatchInput {
  accounts: ReadonlyArray<StagedAccount>;
  balances: ReadonlyArray<StagedBalance>;
  changes: ReadonlyArray<StagedChange>;
  accountMap: ReadonlyMap<string, string | null>;
}

export interface FoundMatch extends Omit<ImportMatch, "choice"> {
  id: MatchId;
  targetId: string;
  targetEtag: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

type Row = ImportMatch["rows"][number];

const closestTo = (value: number, rows: ReadonlyArray<Row>): Array<Row> => {
  const distance = (row: Row) => Math.abs(Math.abs(row.value) - Math.abs(value));
  return [...rows].sort((a, b) => distance(a) - distance(b)).slice(0, 1);
};

const RowAmount = z.object({
  amount: z.number(),
  frequency: z.string().default("monthly"),
  ownership: z.enum(["sole", "joint"]).optional(),
  sharePercent: z.number().nullish(),
});

const HeldRow = z.object({
  id: z.string(),
  attached: z.boolean(),
  months: z.array(z.object({ id: z.string(), month: z.string(), value: z.number() })),
});
type Held = z.infer<typeof HeldRow>;

async function heldBy(
  m: EntityManager,
  userId: string,
  accounts: ReadonlyArray<Account>,
): Promise<Map<string, Held>> {
  if (accounts.length === 0) {
    return new Map();
  }
  const rows = parseRows(
    "imports.matches.held",
    HeldRow,
    await m.query(
      `SELECT a."id"::text AS "id",
         (SELECT coalesce(
            json_agg(
              json_build_object(
                'id', d."id"::text,
                'month', to_char(make_date(d."year", d."month", 1), 'YYYY-MM'),
                'value', d."value"
              ) ORDER BY d."year", d."month"
            ), '[]'::json)
          FROM "account_details" d WHERE d."account_id" = a."id") AS "months",
         (EXISTS (SELECT 1 FROM "account_goals" g WHERE g."account_id" = a."id")
          OR EXISTS (SELECT 1 FROM "transactions" t WHERE t."account_id" = a."id")
          OR EXISTS (SELECT 1 FROM "budget_entries" b WHERE b."link_account_id" = a."id")
          OR EXISTS (SELECT 1 FROM "tax_records" r WHERE r."account_id" = a."id")
          OR EXISTS (SELECT 1 FROM "accounts" o WHERE o."linked_account_id" = a."id")
          OR EXISTS (SELECT 1 FROM "household_shared_accounts" s WHERE s."account_id" = a."id")
          OR EXISTS (SELECT 1 FROM "user_profiles" p WHERE p."user_id" = $2 AND (
            p."tax_pot_account_id" = a."id"
            OR a."id"::text = ANY(p."breathing_room_excluded_account_ids")))
          OR EXISTS (SELECT 1 FROM "retirement_plans" r WHERE r."user_id" = $2
            AND r."excluded_account_ids" @> to_jsonb(a."id"::text))) AS "attached"
       FROM "accounts" a
       WHERE a."id" = ANY($1::uuid[]) AND a."user_id" = $2`,
      [accounts.map((a) => a.id), userId],
    ),
  );
  return new Map(rows.map((row) => [row.id, row]));
}

const heldLines = async (m: EntityManager, userId: string): Promise<ReadonlySet<string>> => {
  const rows = parseRows(
    "imports.matches.held-lines",
    z.object({ id: z.string() }),
    await m.query(
      `SELECT s."budget_entry_id"::text AS "id"
       FROM "household_shared_budget_entries" s WHERE s."user_id" = $1
       UNION
       SELECT l->>'budgetEntryId'
       FROM "retirement_plans" r,
         jsonb_array_elements(coalesce(r."target"->'lineSettings', '[]'::jsonb)) l
       WHERE r."user_id" = $1 AND l->'status' <> '"continues"'::jsonb`,
      [userId],
    ),
  );
  return new Set(rows.map((row) => row.id));
};

export const lockLines = (m: EntityManager, userId: string, ids: ReadonlyArray<string>) =>
  m.query(
    `SELECT 1 FROM "budget_entries"
     WHERE "id" = ANY($1::uuid[]) AND "user_id" = $2 ORDER BY "id" FOR UPDATE`,
    [ids, userId],
  );

const ANY_ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

const idsNamedIn = (changes: ReadonlyArray<StagedChange>): Set<string> =>
  new Set(changes.flatMap((c) => JSON.stringify(c.fields ?? {}).match(ANY_ID) ?? []));

const targetsOf = (changes: ReadonlyArray<StagedChange>): Set<string> =>
  new Set(changes.flatMap((c) => c.targetId ?? []));

type Behind = ReadonlyArray<number | string | null | Held["months"]>;

const versionFor = (
  match: Omit<ImportMatch, "version" | "choice">,
  updatedAt: Date,
  behind: Behind,
): string =>
  createHash("sha256")
    .update(JSON.stringify([match, updatedAt.getTime(), behind]))
    .digest("hex")
    .slice(0, 32);

const found = (
  match: Omit<ImportMatch, "version" | "choice" | "id"> & { id: MatchId },
  target: { id: string; updatedAt: Date },
  behind: Behind,
): FoundMatch => ({
  ...match,
  version: versionFor(match, target.updatedAt, behind),
  targetId: target.id,
  targetEtag: etagFor(target.updatedAt),
});

const KEEP: ReadonlyArray<ImportMatchChoice> = ["saved", "both"];

async function accountMatches(
  m: EntityManager,
  userId: string,
  input: MatchInput,
  open: ReadonlyArray<Account>,
): Promise<Array<FoundMatch>> {
  const taken = new Set(input.accountMap.values());
  const latest = latestBalances(input.balances);
  const targeted = targetsOf(input.changes);
  const named = idsNamedIn(input.changes);
  const isNew = (a: StagedAccount) =>
    latest.has(a.ref) &&
    !input.accountMap.get(a.ref) &&
    (input.accountMap.has(a.ref) || suggestAccount(a, [...open]) === null);
  const candidates = ACCOUNT_MATCHES.flatMap((kind) => {
    const { name, type } = SET_UP_ACCOUNTS[kind.id];
    const own = open.filter((a) => a.name === name && a.type === type);
    const [target] = own;
    if (own.length !== 1 || !target || taken.has(target.id) || targeted.has(target.id)) {
      return [];
    }
    const covered = input.accounts
      .filter((a) => kind.covers.has(a.type) && isNew(a))
      .map((a): Row => ({
        part: "accounts",
        ref: a.ref,
        name: a.name,
        value: storedBalance(a.type, latest.get(a.ref)?.value ?? 0),
      }));
    const rows = kind.isOne ? closestTo(Number(target.balance), covered) : covered;
    return rows.length > 0 ? [{ kind, target, rows }] : [];
  });
  const held = await heldBy(
    m,
    userId,
    candidates.map((c) => c.target),
  );
  return candidates.map(({ kind, target, rows }) => {
    const { months = [], attached = true } = held.get(target.id) ?? {};
    const newest = latest.get(rows[0]?.ref ?? "")?.month ?? "";
    const losesMonth = months.some(({ month }) => month > newest);
    const isAlone = !attached && !target.linkedAccountId && !named.has(target.id);
    const takesFile =
      !target.connectionId &&
      months.length <= 1 &&
      !months.some(({ id }) => targeted.has(id)) &&
      (kind.isOne === true || isAlone);
    return found(
      {
        id: kind.id,
        area: "accounts",
        name: target.name,
        value: Number(target.balance),
        rows,
        choices: takesFile ? ["file", ...KEEP] : [...KEEP],
        suggested: takesFile ? "file" : "saved",
        deletes: kind.isOne ? (losesMonth ? "balance" : null) : "account",
      },
      target,
      [months],
    );
  });
}

const fieldText = (fields: JsonObject | undefined, name: string): string => {
  const value = fields?.[name];
  return typeof value === "string" ? value : "";
};

const mortgagePaysHousing = (open: ReadonlyArray<Account>): boolean =>
  open.some(
    (a) =>
      a.type === "Mortgage" &&
      !isBuyToLetAccount(a) &&
      (Number(a.monthlyContribution ?? 0) > 0 ||
        (a.interestRate !== null && a.termMonths !== null)),
  );

async function budgetMatches(
  m: EntityManager,
  userId: string,
  input: MatchInput,
  open: ReadonlyArray<Account>,
): Promise<Array<FoundMatch>> {
  const adds = input.changes
    .filter((c) => c.kind === "budget_entry" && c.action === "add" && !c.fields?.linkKind)
    .map((c) => ({
      isIncome: c.fields?.isIncome === true,
      category: fieldText(c.fields, "category"),
      row: {
        part: "changes",
        ref: c.ref,
        name: fieldText(c.fields, "name"),
        value: round2(budgetRowMonthly(RowAmount.parse(c.fields))),
      } satisfies Row,
    }));
  if (adds.length === 0) {
    return [];
  }
  const targeted = targetsOf(input.changes);
  const [entries, held, profile] = await Promise.all([
    m.find(BudgetEntry, { where: { userId } }),
    heldLines(m, userId),
    m.findOne(UserProfile, {
      where: { userId },
      select: {
        id: true,
        monthlyHousingCost: true,
        monthlyTakeHome: true,
        monthlyOtherOutgoings: true,
      },
    }),
  ]);
  const named = idsNamedIn(input.changes);
  const editsHousing = input.changes.some(
    (c) => c.kind === "profile_finance" && c.fields?.monthlyHousingCost !== undefined,
  );
  const lines = entries.filter((line) => !targeted.has(line.id));
  const behind = [
    profile?.monthlyHousingCost ?? null,
    profile?.monthlyTakeHome ?? null,
    profile?.monthlyOtherOutgoings ?? null,
  ];
  const lineOf = (record: { name: string; category: string }) => {
    const own = lines.filter(
      (line) => line.name === record.name && line.category === record.category && !line.linkKind,
    );
    return own.length === 1 ? own[0] : undefined;
  };
  const income = adds.filter((a) => a.isIncome).map((a) => a.row);
  const pay = income.filter((row) => PAY_NAME.test(row.name));
  const spending = adds.filter((a) => !a.isIncome);
  const housing = spending
    .filter((a) => a.category === BUDGET_HOUSING_CATEGORY && HOUSING_NAME.test(a.row.name))
    .map((a) => a.row);
  const housingRefs = new Set(housing.map((row) => row.ref));
  const living = spending
    .filter(
      (a) =>
        a.category !== DEBT_CATEGORY &&
        a.category !== BUDGET_SAVINGS_CATEGORY &&
        !housingRefs.has(a.row.ref),
    )
    .map((a) => a.row);

  const out: Array<FoundMatch> = [];
  const replaced = (
    id: MatchId,
    line: BudgetEntry | undefined,
    rows: Array<Row>,
    isSure = true,
  ) => {
    if (line && rows.length > 0) {
      const takesFile = !held.has(line.id) && !named.has(line.id);
      out.push(
        found(
          {
            id,
            area: "budget",
            name: line.name,
            value: round2(budgetRowMonthly(line)),
            rows,
            choices: takesFile ? ["file", ...KEEP] : [...KEEP],
            suggested: takesFile && isSure ? "file" : "saved",
            deletes: "budget_entry",
          },
          line,
          behind,
        ),
      );
    }
  };
  replaced(
    "take_home",
    lineOf(SET_UP_BUDGET_LINES.takeHome),
    pay.length > 0 ? pay : income.length === 1 ? income : [],
    pay.length > 0,
  );
  const housingLine = lines.find(
    (line) => line.linkKind === "housing" && HOUSING_LINES.has(line.name),
  );
  if (housingLine && housing.length > 0) {
    const value = Number(profile?.monthlyHousingCost ?? 0);
    const rows = closestTo(value, housing);
    const takesFile = profile !== null && !editsHousing && !mortgagePaysHousing(open);
    out.push(
      found(
        {
          id: "housing",
          area: "budget",
          name: housingLine.name,
          value,
          rows,
          choices: takesFile ? ["file", ...KEEP] : [...KEEP],
          suggested: takesFile && rows[0]?.value !== value ? "file" : "saved",
          deletes: null,
        },
        housingLine,
        behind,
      ),
    );
  }
  replaced("living", lineOf(SET_UP_BUDGET_LINES.living), living);
  return out;
}

export async function findMatches(
  m: EntityManager,
  userId: string,
  input: MatchInput,
): Promise<Array<FoundMatch>> {
  if (input.accounts.length + input.changes.length === 0) {
    return [];
  }
  const open = await m.find(Account, { where: { userId, closedOn: IsNull() } });
  return [
    ...(await accountMatches(m, userId, input, open)),
    ...(await budgetMatches(m, userId, input, open)),
  ];
}

export function choicesFor(
  matches: ReadonlyArray<FoundMatch>,
  sent: ReadonlyArray<{ id: string; choice: ImportMatchChoice; version: string }>,
): Map<string, ImportMatchChoice> {
  const byId = new Map(matches.map((match) => [match.id as string, match]));
  const choices = new Map<string, ImportMatchChoice>();
  for (const { id, choice, version } of sent) {
    const match = byId.get(id);
    if (!match || match.version !== version || !match.choices.includes(choice) || choices.has(id)) {
      throw matchesChanged();
    }
    choices.set(id, choice);
  }
  return choices;
}

export function assertAllSent(
  matches: ReadonlyArray<FoundMatch>,
  sent: ReadonlyArray<{ id: string }>,
): void {
  const ids = new Set(sent.map(({ id }) => id));
  if (matches.some(({ id }) => !ids.has(id))) {
    throw matchesChanged();
  }
}

export function previewChoices(
  matches: ReadonlyArray<FoundMatch>,
  sent: Readonly<Record<string, ImportMatchChoice>>,
): Map<string, ImportMatchChoice> {
  const asked = new Map(Object.entries(sent));
  return new Map(
    matches.flatMap(({ id, choices }) => {
      const choice = asked.get(id);
      return choice && choices.includes(choice) ? [[id, choice] as const] : [];
    }),
  );
}

const matchesChanged = () =>
  new ConflictException({
    code: "import_changed",
    message: "Your records have changed since this import was opened. Open it again.",
  });

export interface MatchEffects {
  leaveAccounts: Set<string>;
  leaveChanges: Set<string>;
  onto: Map<string, string>;
  replaced: Array<FoundMatch>;
}

export function effectsOf(
  matches: ReadonlyArray<FoundMatch>,
  choices: ReadonlyMap<string, ImportMatchChoice>,
  isSaved: (row: Row) => boolean = () => true,
): MatchEffects {
  const effects: MatchEffects = {
    leaveAccounts: new Set(),
    leaveChanges: new Set(),
    onto: new Map(),
    replaced: [],
  };
  const leave = (row: Row) =>
    (row.part === "accounts" ? effects.leaveAccounts : effects.leaveChanges).add(row.ref);
  for (const match of matches) {
    const choice = choices.get(match.id) ?? "both";
    if (choice === "saved") {
      match.rows.forEach(leave);
    }
    const saved = match.rows.filter(isSaved);
    const [first] = saved;
    if (choice !== "file" || !first) {
      continue;
    }
    if (match.id === "mortgage" || match.id === "home") {
      effects.onto.set(first.ref, match.targetId);
    } else if (match.id === "housing") {
      leave(first);
    }
    effects.replaced.push({ ...match, rows: saved });
  }
  return effects;
}

const MATCH_REF = "match:";
export const isMatchRef = (ref: string): boolean => ref.startsWith(MATCH_REF);

const MatchConflict = z.object({
  conflicts: z.array(z.object({ ref: z.string() })),
});

export async function applyWithMatches<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const refused =
      error instanceof ConflictException ? MatchConflict.safeParse(error.getResponse()) : null;
    if (refused?.data?.conflicts.some(({ ref }) => isMatchRef(ref))) {
      throw matchesChanged();
    }
    throw error;
  }
}

const totalOf = (rows: ReadonlyArray<Row>): number =>
  round2(rows.reduce((sum, row) => sum + row.value, 0));

function profileFields(
  replaced: ReadonlyArray<FoundMatch>,
  profile: Pick<UserProfile, "annualSalary" | "monthlyTakeHome" | "monthlyOtherOutgoings">,
): JsonObject {
  const fields: JsonObject = {};
  for (const { id, rows } of replaced) {
    if (id === "housing") {
      fields.monthlyHousingCost = totalOf(rows);
    }
    if (id === "take_home" && !profile.annualSalary && profile.monthlyTakeHome !== null) {
      fields.monthlyTakeHome = totalOf(rows);
    }
    if (id === "living" && profile.monthlyOtherOutgoings !== null) {
      fields.monthlyOtherOutgoings = totalOf(rows);
    }
  }
  return fields;
}

const OwnMonthRow = z.object({ id: z.number(), month: z.string() });

async function onlyMonthBefore(
  m: EntityManager,
  userId: string,
  accountId: string,
  batchId: string,
): Promise<{ id: string; month: string } | null> {
  const rows = parseRows(
    "imports.matches.own-month",
    OwnMonthRow,
    await m.query(
      `SELECT "id", to_char(make_date("year", "month", 1), 'YYYY-MM') AS "month"
       FROM "account_details"
       WHERE "account_id" = $1 AND "user_id" = $2 AND "import_batch_id" IS DISTINCT FROM $3
       LIMIT 2`,
      [accountId, userId, batchId],
    ),
  );
  const [only] = rows;
  return rows.length === 1 && only ? { id: String(only.id), month: only.month } : null;
}

export async function matchChanges(
  handlers: ChangeHandlers,
  m: EntityManager,
  userId: string,
  replaced: ReadonlyArray<FoundMatch>,
  staged: Pick<MatchInput, "accounts" | "balances"> & { batchId: string },
  ticked: ReadonlyArray<StagedChange>,
): Promise<{ ticked: Array<StagedChange>; made: Array<StagedChange> }> {
  if (replaced.length === 0) {
    return { ticked: [...ticked], made: [] };
  }
  const made: Array<StagedChange> = [];
  const change = async (
    kind: "account" | "balance" | "budget_entry" | "profile_finance",
    id: string,
    targetId: string,
    { fields, etag }: { fields?: JsonObject; etag?: string } = {},
  ) => {
    const handler = handlerFor(handlers, kind);
    const load = await handler?.loadForStage(m, userId, targetId);
    if (!handler || !load) {
      throw matchesChanged();
    }
    made.push({
      ref: `${MATCH_REF}${id}`,
      kind,
      action: fields ? "edit" : "delete",
      targetId,
      baseEtag: etag ?? load.etag,
      prior: fields ? priorForEdit(handler, load.prior, fields) : load.prior,
      ...(fields && { fields }),
    });
  };
  const accountByRef = new Map(staged.accounts.map((a) => [a.ref, a]));
  const latest = latestBalances(staged.balances);
  for (const match of replaced) {
    if (match.id === "mortgage" || match.id === "home") {
      const ref = match.rows[0]?.ref ?? "";
      const details = accountByRef.get(ref)?.details ?? {};
      if (Object.keys(details).length > 0) {
        await change("account", match.id, match.targetId, { fields: { ...details } });
      }
      const own = await onlyMonthBefore(m, userId, match.targetId, staged.batchId);
      if (own && own.month > (latest.get(ref)?.month ?? own.month)) {
        await change("balance", `${match.id}:month`, own.id);
      }
    } else if (match.id !== "housing") {
      const kind = match.area === "accounts" ? "account" : "budget_entry";
      await change(kind, match.id, match.targetId, { etag: match.targetEtag });
    }
  }
  const profile = await m.findOne(UserProfile, {
    where: { userId },
    select: { id: true, annualSalary: true, monthlyTakeHome: true, monthlyOtherOutgoings: true },
  });
  const fields = profile ? profileFields(replaced, profile) : {};
  if (Object.keys(fields).length === 0) {
    return { ticked: [...ticked], made };
  }
  const own = ticked.find((c) => c.kind === "profile_finance" && c.action === "edit");
  if (!own) {
    await change("profile_finance", "profile", userId, { fields });
    return { ticked: [...ticked], made };
  }
  const merged = { ...own, fields: { ...fields, ...own.fields } };
  return { ticked: ticked.map((c) => (c === own ? merged : c)), made };
}

export async function netWorthWith(
  m: EntityManager,
  userId: string,
  input: MatchInput,
  effects: MatchEffects,
): Promise<{ now: number; after: number }> {
  const [open, profile] = await Promise.all([
    m.find(Account, { where: { userId, closedOn: IsNull() } }),
    m.findOne(UserProfile, {
      where: { userId },
      select: {
        id: true,
        netWorthCountsProperty: true,
        netWorthCountsStudentLoan: true,
        netWorthCountsPension: true,
      },
    }),
  ]);
  const basis = netWorthBasisFromProfile(profile);
  type Counted = Pick<Account, "id" | "name" | "balance"> &
    Partial<Omit<Account, "type">> & { type: string };
  const worth = (accounts: ReadonlyArray<Counted>) =>
    round2(new PortfolioSnapshot(accounts.map((a) => ({ ...a }))).getTotalNetWorth(basis));
  const gone = new Set(
    effects.replaced.flatMap((match) =>
      match.area === "accounts" && match.id !== "mortgage" && match.id !== "home"
        ? [match.targetId]
        : [],
    ),
  );
  const latest = latestBalances(input.balances);
  const next = new Map<string, Counted>(open.filter((a) => !gone.has(a.id)).map((a) => [a.id, a]));
  for (const staged of input.accounts) {
    if (effects.leaveAccounts.has(staged.ref)) {
      continue;
    }
    const balance = latest.get(staged.ref);
    const targetId = effects.onto.get(staged.ref);
    const target = targetId ? next.get(targetId) : undefined;
    if (!target) {
      const value = storedBalance(staged.type, balance?.value ?? 0);
      next.set(staged.ref, {
        id: staged.ref,
        name: staged.name,
        type: staged.type,
        balance: value,
      });
    } else if (balance) {
      next.set(target.id, { ...target, balance: storedBalance(target.type, balance.value) });
    }
  }
  return { now: worth(open), after: worth([...next.values()]) };
}
