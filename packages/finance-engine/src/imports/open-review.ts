import {
  choicesAfterArrival,
  importCommit,
  importPlan,
  INITIAL_CHOICES,
  isRowSaved,
  losesReplaceTick,
} from "./import-choices.js";
import type { ImportChoices, ImportCommit, ImportPlan } from "./import-choices.js";
import {
  changedSince,
  changePlan,
  initialAccountMap,
  initialChangeSelection,
  keepReadyTicks,
  mapAfterArrival,
  partsOf,
  tickedDeletes,
  tickedInvoiceStatus,
  tickedRefs,
  ticksAfterArrival,
  untickedForRequired,
} from "./review.js";
import type {
  AccountMap,
  ChangePlan,
  ChangeRow,
  ImportMatch,
  ImportPreview,
  MatchChoice,
  PreviewAccount,
  PreviewRow,
} from "./review.js";

/** An import under review: what the server last said of it, and what the person has chosen. */
export interface OpenReview {
  preview: ImportPreview;
  map: AccountMap;
  picks: Readonly<Record<string, MatchChoice>>;
  asked: Readonly<Record<string, string>>;
  choices: ImportChoices;
  ticked: ReadonlySet<string>;
  changed: ReadonlySet<string>;
}

/** The body of a dry run. */
export interface PreviewAsk {
  accountMap?: AccountMap;
  matches?: Record<string, MatchChoice>;
}

const matchesOf = (preview: ImportPreview): Array<ImportMatch> => preview.matches ?? [];

/** The choice in force for a match: the person's own, or the one Flump suggests. */
export const choiceOf = (match: ImportMatch, picks: OpenReview["picks"]): MatchChoice => {
  const pick = Object.hasOwn(picks, match.id) ? picks[match.id] : undefined;
  return pick && match.choices.includes(pick) ? pick : match.suggested;
};

const isAsked = ({ id, version }: ImportMatch, asked: OpenReview["asked"]): boolean =>
  Object.hasOwn(asked, id) && asked[id] === version;

/** Whether there is a match the person has not been asked about as it stands now. */
export const hasUnasked = ({ preview, asked }: OpenReview): boolean =>
  matchesOf(preview).some((match) => !isAsked(match, asked));

/** The review once the person has gone past the matches on screen. */
export const withMatchesAsked = (review: OpenReview): OpenReview => ({
  ...review,
  asked: Object.fromEntries(matchesOf(review.preview).map(({ id, version }) => [id, version])),
});

const takenInPlace = (preview: ImportPreview): Map<string, string> =>
  new Map(
    matchesOf(preview).flatMap((match) =>
      match.choice === "file" && match.area === "accounts"
        ? match.rows.flatMap(({ ref }) => {
            const id = preview.accounts.find((a) => a.ref === ref)?.mappedAccountId;
            return id ? [[ref, id] as const] : [];
          })
        : [],
    ),
  );

const mappedByPerson = (preview: ImportPreview, map: AccountMap): Array<PreviewAccount> => {
  const inPlace = takenInPlace(preview);
  return preview.accounts.map((a) =>
    inPlace.has(a.ref) && !(Object.hasOwn(map, a.ref) && map[a.ref])
      ? { ...a, mappedAccountId: null }
      : a,
  );
};

/** A review as it opens, on Flump's own suggestions. */
export const openReview = (preview: ImportPreview): OpenReview => ({
  preview,
  map: initialAccountMap(mappedByPerson(preview, {})),
  picks: {},
  asked: {},
  choices: INITIAL_CHOICES,
  ticked: initialChangeSelection(preview.changes ?? []),
  changed: new Set(),
});

/** The dry run that shows what these choices would save. */
export function previewAsk({ preview, map, picks }: OpenReview): PreviewAsk {
  const matches = matchesOf(preview);
  return {
    ...(partsOf(preview).includes("accounts") && { accountMap: map }),
    ...(matches.length > 0 && {
      matches: Object.fromEntries(matches.map((match) => [match.id, choiceOf(match, picks)])),
    }),
  };
}

/** Whether the preview was worked out with the choices on screen, so a save does what it shows. */
export const isCurrent = ({ preview, map, picks }: OpenReview): boolean =>
  mappedByPerson(preview, map).every(
    (a) => Object.hasOwn(map, a.ref) && map[a.ref] === (a.mappedAccountId ?? null),
  ) && matchesOf(preview).every((match) => match.choice === choiceOf(match, picks));

export interface ShownReview {
  preview: ImportPreview;
  map: AccountMap;
  changes: Array<ChangeRow>;
  ticked: Set<string>;
}

/** The rows left to check: without those the person keeps Flump's own figures over. */
export function shownReview({ preview, map, picks, choices, ticked }: OpenReview): ShownReview {
  const left = { accounts: new Set<string>(), changes: new Set<string>() };
  for (const match of matchesOf(preview)) {
    for (const row of choiceOf(match, picks) === "saved" ? match.rows : []) {
      left[row.part].add(row.ref);
    }
  }
  const lacksAccount = ({ accountRefs = [] }: ChangeRow) =>
    accountRefs.some((ref) => left.accounts.has(ref) || choices.leftAccounts.has(ref));
  const changes = (preview.changes ?? [])
    .filter((c) => !left.changes.has(c.ref))
    .map((c): ChangeRow =>
      c.status === "ready" && lacksAccount(c)
        ? { ...c, status: "blocked", code: "account_left_out" }
        : c,
    );
  const inPlace = takenInPlace(preview);
  return {
    preview: {
      ...preview,
      accounts: preview.accounts.filter((a) => !left.accounts.has(a.ref)),
      rows: preview.rows.filter((r) => !left.accounts.has(r.ref)),
      changes,
    },
    map: Object.fromEntries(
      Object.entries(map).map(([ref, id]) => [ref, id ?? inPlace.get(ref) ?? null]),
    ),
    changes,
    ticked: keepReadyTicks(changes, ticked),
  };
}

const replacedBy = (
  { preview, picks, choices }: OpenReview,
  { ticked }: ShownReview,
): Array<{ match: ImportMatch; kept: ImportMatch["rows"] }> =>
  matchesOf(preview).flatMap((match) => {
    const kept = match.rows.filter((row) =>
      row.part === "accounts" ? !choices.leftAccounts.has(row.ref) : ticked.has(row.ref),
    );
    return choiceOf(match, picks) === "file" && kept.length > 0 ? [{ match, kept }] : [];
  });

/** Set-up answers a save would replace though some of the figures taking their place are left out. */
export function partlyReplaced(review: OpenReview, shown: ShownReview): Array<ImportMatch> {
  const { preview, choices } = review;
  const newest = new Map<string, PreviewRow>();
  for (const row of preview.rows) {
    if (row.month >= (newest.get(row.ref)?.month ?? "")) {
      newest.set(row.ref, row);
    }
  }
  const lacksNewest = ({ part, ref }: ImportMatch["rows"][number]) => {
    const row = part === "accounts" ? newest.get(ref) : undefined;
    return row !== undefined && row.status !== "unchanged" && !isRowSaved(row, choices);
  };
  return replacedBy(review, shown).flatMap(({ match, kept }) =>
    kept.length < match.rows.length || kept.some(lacksNewest) ? [match] : [],
  );
}

/** Every record a save would delete, for its warning: ticked deletes and replaced set-up answers. */
export function deletedRecords(
  review: OpenReview,
  shown: ShownReview,
): Array<Pick<ChangeRow, "ref" | "kind" | "title">> {
  const replaced = replacedBy(review, shown).flatMap(({ match }) =>
    match.deletes ? [{ ref: `match:${match.id}`, kind: match.deletes, title: match.name }] : [],
  );
  return [...replaced, ...tickedDeletes(shown.changes, shown.ticked)];
}

/** Net worth before and after the save, or null once a balance is left out, as it no longer holds. */
export const netWorthShown = ({ preview, choices }: OpenReview): ImportPreview["netWorth"] =>
  choices.leftAccounts.size + choices.leftRows.size > 0 ? null : preview.netWorth;

export interface ReviewPlan {
  balances: ImportPlan;
  changes: ChangePlan;
  /** How many records saving writes. None is nothing to save. */
  writes: number;
}

/** What saving will do with the choices on screen. */
export function reviewPlan(
  { preview, map, changes, ticked }: ShownReview,
  choices: ImportChoices,
): ReviewPlan {
  const balances = importPlan(preview, map, choices);
  const plan = changePlan(changes, ticked);
  return {
    balances,
    changes: plan,
    writes:
      balances.accounts + balances.new + balances.overwrite + plan.add + plan.edit + plan.delete,
  };
}

/** Changes the ticks on screen, keeping those of changes that cannot be saved just now. */
export function withTicks(
  review: OpenReview,
  change: (changes: ReadonlyArray<ChangeRow>, ticked: ReadonlySet<string>) => Iterable<string>,
): OpenReview {
  const { changes, ticked } = shownReview(review);
  const ready = new Set(changes.flatMap((c) => (c.status === "ready" ? [c.ref] : [])));
  const held = [...review.ticked].filter((ref) => !ready.has(ref));
  return { ...review, ticked: new Set([...change(changes, ticked), ...held]) };
}

/** Sends an account of the file to a saved one, or to a new one with null. */
export function matchAccount(review: OpenReview, ref: string, id: string | null): OpenReview {
  const inPlace =
    id === null && takenInPlace(review.preview).has(ref)
      ? matchesOf(review.preview).find((match) => match.rows.some((row) => row.ref === ref))
      : undefined;
  return {
    ...review,
    map: { ...review.map, [ref]: id },
    ...(inPlace && { picks: { ...review.picks, [inPlace.id]: "both" as const } }),
  };
}

/** The review with a fresh preview, keeping every choice that still holds. */
export function withPreview(review: OpenReview, next: ImportPreview): OpenReview {
  const { preview, map, choices, ticked, changed } = review;
  const after = next.changes ?? [];
  const isReady = new Set(after.flatMap((c) => (c.status === "ready" ? [c.ref] : [])));
  return {
    ...review,
    preview: next,
    map: mapAfterArrival(mappedByPerson(next, map), map),
    choices: choicesAfterArrival(preview.rows, next.rows, choices),
    ticked: ticksAfterArrival(preview.changes ?? [], after, ticked),
    changed: new Set([...changed].filter((ref) => !isReady.has(ref))),
  };
}

/** An import read again: the review to show, and what the person is told about it. */
export interface ReviewArrival {
  review: OpenReview;
  /** More of the import came, or it is not the import that was on screen. */
  hasMore: boolean;
  /** A balance ticked to replace has changed, so its tick was dropped. */
  hasLostReplaceTick: boolean;
  /** Changes that lost their tick because one they need is not ticked. */
  unticked: Array<ChangeRow>;
}

/** Takes in a second look at the import, and marks the changes that can no longer be saved. */
export function reviewArrival(review: OpenReview, next: ImportPreview): ReviewArrival {
  const before = shownReview(review);
  const read = withPreview(review, next);
  const after = shownReview(read);
  return {
    review: { ...read, changed: changedSince(before.changes, after.changes) },
    hasMore: next.version !== review.preview.version,
    hasLostReplaceTick: losesReplaceTick(before.preview.rows, after.preview.rows, review.choices),
    unticked: untickedForRequired(after.changes, before.ticked, after.ticked),
  };
}

/** The warnings the person confirmed before the save. */
export interface CommitConfirmations {
  deletes?: boolean;
  businessDetails?: boolean;
  invoiceStatus?: boolean;
}

export interface ReviewCommit extends Partial<ImportCommit> {
  parts?: Array<"accounts" | "changes">;
  matches?: Array<{ id: string; choice: MatchChoice; version: string }>;
  rows?: Array<string>;
  confirmDeletes?: true;
  confirmBusinessDetails?: true;
  confirmInvoiceStatus?: true;
  confirmInvoiceIncome?: true;
}

/** The body of the save. An older backend refuses a field it did not show, so none is sent. */
export function reviewCommit(review: OpenReview, confirm: CommitConfirmations = {}): ReviewCommit {
  const { preview, map, choices, picks, asked } = review;
  const parts = partsOf(preview);
  const matches = matchesOf(preview).filter((match) => isAsked(match, asked));
  const shown = shownReview(review);
  return {
    ...(parts.length > 1 && { parts }),
    ...((preview.parts ?? []).length > 0 && {
      matches: matches.map((match) => ({
        id: match.id,
        choice: choiceOf(match, picks),
        version: match.version,
      })),
    }),
    ...(parts.includes("accounts") && {
      ...importCommit(shown.preview, shown.map, choices),
      accountMap: map,
    }),
    ...(parts.includes("changes") && { rows: tickedRefs(shown.changes, shown.ticked) }),
    ...(confirm.deletes === true && { confirmDeletes: true }),
    ...(confirm.businessDetails === true && { confirmBusinessDetails: true }),
    ...(confirm.invoiceStatus === true && { confirmInvoiceStatus: true }),
    ...(confirm.invoiceStatus === true &&
      tickedInvoiceStatus(shown.changes, shown.ticked).some(
        (change) => change.confirm === "invoice_income",
      ) && { confirmInvoiceIncome: true }),
  };
}

const LISTED_MATCH_ROWS = 3;

/** A match's rows as listed, or null when there are too many to list; and what they come to. */
export const matchRows = ({ rows }: ImportMatch) => ({
  listed: rows.length > LISTED_MATCH_ROWS ? null : rows,
  total: Math.round(rows.reduce((sum, row) => sum + row.value, 0) * 100) / 100,
});
