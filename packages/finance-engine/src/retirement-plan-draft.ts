import { retirementPlanFormSeed } from "./retirement-page.js";
import type { RetirementPlanForm, RetirementPlanSaveBody } from "./retirement-page.js";

type SavedPlan = NonNullable<Parameters<typeof retirementPlanFormSeed>[0]> & {
  updatedAt?: string | null;
};

/** The plan form as typed, with the saved plan it follows. */
export interface RetirementPlanDraft {
  savedPlan: SavedPlan;
  typed: RetirementPlanForm;
  startedFrom: RetirementPlanForm;
  replaced: RetirementPlanForm;
  sent: { typed: RetirementPlanForm; saved: RetirementPlanForm } | null;
}

interface SavedTogether {
  fields: ReadonlyArray<keyof RetirementPlanForm>;
  says: (form: RetirementPlanForm) => string;
  rows?: boolean;
}

const alone = (field: keyof RetirementPlanForm): SavedTogether => ({
  fields: [field],
  says: (form) => String(form[field]),
});

const rowsSay = (rows: ReadonlyArray<{ key: number }>): string =>
  JSON.stringify(rows.map(({ key: _key, ...row }) => row));

/** The form's fields in the groups the server saves as one. */
export const SAVED_TOGETHER: ReadonlyArray<SavedTogether> = [
  alone("retirementAge"),
  alone("planToAge"),
  alone("statePensionAge"),
  alone("qualifyingYears"),
  alone("forecast"),
  alone("inflation"),
  {
    fields: ["targetMode", "typedTarget", "lineStatuses"],
    says: (form) =>
      form.targetMode === "typed"
        ? form.typedTarget
        : JSON.stringify(
            Object.entries(form.lineStatuses)
              .filter(([, status]) => status !== "continues")
              .sort(([a], [b]) => a.localeCompare(b)),
          ),
  },
  {
    fields: ["lower", "middle", "higher"],
    says: (form) => JSON.stringify([form.lower, form.middle, form.higher]),
  },
  {
    fields: ["excludedAccountIds"],
    says: (form) => JSON.stringify([...form.excludedAccountIds].sort()),
  },
  { fields: ["spendingSteps"], says: (form) => rowsSay(form.spendingSteps), rows: true },
  {
    fields: ["finalSalaryPensions"],
    says: (form) => rowsSay(form.finalSalaryPensions),
    rows: true,
  },
];

const copied = (
  to: RetirementPlanForm,
  from: RetirementPlanForm,
  fields: SavedTogether["fields"],
): RetirementPlanForm => ({
  ...to,
  ...Object.fromEntries(fields.map((field) => [field, from[field]])),
});

/** The form as the saved plan fills it. */
export function startPlanDraft(savedPlan: SavedPlan): RetirementPlanDraft {
  const seed = retirementPlanFormSeed(savedPlan);
  return { savedPlan, typed: seed, startedFrom: seed, replaced: seed, sent: null };
}

/** The draft as a save is sent, so its answer is known as this form's own. */
export function sendPlanDraft(
  draft: RetirementPlanDraft,
  body: RetirementPlanSaveBody,
): RetirementPlanDraft {
  const {
    spendingSteps = draft.savedPlan.spendingSteps,
    finalSalaryPensions = draft.savedPlan.finalSalaryPensions,
    ...rest
  } = body;
  return {
    ...draft,
    sent: {
      typed: draft.typed,
      saved: retirementPlanFormSeed({
        ...draft.savedPlan,
        ...rest,
        spendingSteps,
        finalSalaryPensions,
      }),
    },
  };
}

/** The draft on a newly read plan: boxes left alone take its values, typed ones stay. */
export function followSavedPlan(
  draft: RetirementPlanDraft,
  savedPlan: SavedPlan,
): RetirementPlanDraft {
  const before = retirementPlanFormSeed(draft.savedPlan);
  const now = retirementPlanFormSeed(savedPlan);
  const sameVersion = (draft.savedPlan.updatedAt ?? null) === (savedPlan.updatedAt ?? null);
  const { sent } = draft;
  let { typed, startedFrom, replaced } = draft;
  let landed = true;
  for (const { fields, says, rows } of SAVED_TOGETHER) {
    const same = (a: RetirementPlanForm, b: RetirementPlanForm) => says(a) === says(b);
    const isOurs = sent !== null && same(now, sent.saved);
    landed &&= isOurs;
    const from = isOurs ? sent.saved : startedFrom;
    const untouched = same(typed, from) || (isOurs && same(typed, sent.typed));
    const putBack = sameVersion && !same(before, now) && same(now, replaced);
    if (untouched) {
      typed = rows && same(typed, now) ? typed : copied(typed, now, fields);
    } else if (!putBack && !same(from, now) && !same(typed, now)) {
      continue;
    }
    if (!same(startedFrom, now)) {
      replaced = copied(replaced, sameVersion ? startedFrom : now, fields);
    }
    startedFrom = copied(startedFrom, now, fields);
  }
  return {
    savedPlan,
    typed,
    startedFrom,
    replaced,
    sent: landed || !sameVersion ? null : sent,
  };
}

/** True when something typed was also changed in the saved plan since, and not by this form. */
export function isChangedElsewhere({
  savedPlan,
  typed,
  startedFrom,
}: RetirementPlanDraft): boolean {
  const now = retirementPlanFormSeed(savedPlan);
  return SAVED_TOGETHER.some(
    ({ says }) => says(startedFrom) !== says(now) && says(typed) !== says(now),
  );
}

/** The draft once the person has been told of the change elsewhere: what they typed may be saved. */
export function acceptSavedPlan(draft: RetirementPlanDraft): RetirementPlanDraft {
  return { ...draft, startedFrom: retirementPlanFormSeed(draft.savedPlan) };
}
