import type { AiDataSet } from "./ai-data-access.js";
import { usesUkRules } from "./countries.js";
import type { FeatureKey } from "./features.js";
import type { ImportBatchListResponse } from "./imports.js";
import type { McpConnectionDto } from "./mcp-tokens.js";

const AI_SET_UP_AREAS: ReadonlyArray<FeatureKey> = ["aiSetUp", "connectAi", "imports", "plus"];

/** Whether to offer it. Not while the flags are unknown, so nobody pays for an area that is off. */
export const isAiSetUpOpen = (features: ReadonlyArray<FeatureKey> | null): boolean =>
  features !== null && AI_SET_UP_AREAS.every((area) => features.includes(area));

/** The screens, in order. A person can go back to any before the figures arrive. */
export const AI_SET_UP_SCREENS = [
  "app",
  "before",
  "data",
  "connect",
  "send",
  "arriving",
  "check",
  "finish",
] as const;
export type AiSetUpScreen = (typeof AI_SET_UP_SCREENS)[number];

type ListedImport = ImportBatchListResponse[number];

export interface AiSetUpFacts {
  readonly agreed: boolean;
  readonly plus: boolean;
  readonly dataSets: ReadonlyArray<AiDataSet>;
  readonly apps: ReadonlyArray<Pick<McpConnectionDto, "status">>;
  readonly imports: ReadonlyArray<Pick<ListedImport, "status" | "stillArriving" | "batchId">>;
  readonly setUpDone: boolean;
}

/** The import to check, or null: the newest one still open. */
export const openAiSetUpImport = <T extends Pick<ListedImport, "status">>(
  imports: ReadonlyArray<T>,
): T | null => imports.find((batch) => batch.status === "staged") ?? null;

/** The furthest screen someone can be on. Figures that have come in are shown before anything else. */
export function furthestAiSetUpScreen(facts: AiSetUpFacts): AiSetUpScreen {
  const open = openAiSetUpImport(facts.imports);
  if (open) {
    return open.stillArriving ? "arriving" : "check";
  }
  if (!facts.setUpDone && facts.imports.some((batch) => batch.status === "committed")) {
    return "finish";
  }
  if (!facts.agreed) {
    return "app";
  }
  if (!facts.plus) {
    return "before";
  }
  if (facts.dataSets.length === 0) {
    return "data";
  }
  return facts.apps.some((app) => app.status === "approved") ? "send" : "connect";
}

/** The screen asked for when it is behind the furthest, else the furthest. No going back once figures arrive. */
export function aiSetUpScreen(facts: AiSetUpFacts, asked: string | null): AiSetUpScreen {
  const furthest = furthestAiSetUpScreen(facts);
  const wanted = AI_SET_UP_SCREENS.findIndex((screen) => screen === asked);
  const last = AI_SET_UP_SCREENS.indexOf(furthest);
  return wanted >= 0 && wanted < last && last <= AI_SET_UP_SCREENS.indexOf("send")
    ? (AI_SET_UP_SCREENS[wanted] ?? furthest)
    : furthest;
}

const STEP_OF: Readonly<Partial<Record<AiSetUpScreen, 1 | 2 | 3 | 4>>> = {
  data: 1,
  connect: 1,
  send: 2,
  arriving: 2,
  check: 3,
  finish: 4,
};

/** "Step 2 of 4" for a screen, or null before the steps start. Later there is no fourth step. */
export function aiSetUpStep(
  screen: AiSetUpScreen,
  setUpDone: boolean,
): { step: number; of: number } | null {
  const step = STEP_OF[screen];
  return step === undefined ? null : { step, of: setUpDone ? 3 : 4 };
}

export interface ArrivingCounts {
  readonly accounts: number;
  readonly balances: number;
  readonly budgetLines: number;
  readonly other: number;
}

/** What an open import holds so far. `rows` counts accounts, balances and changes together. */
export function arrivingCounts(
  batch: Pick<ListedImport, "rows" | "holds" | "changeKinds">,
): ArrivingCounts {
  const accounts = batch.holds?.accountCount ?? 0;
  const changes = batch.changeKinds.reduce((sum, { count }) => sum + count, 0);
  const budgetLines = batch.changeKinds
    .filter(({ kind }) => kind === "budget_entry")
    .reduce((sum, { count }) => sum + count, 0);
  return {
    accounts,
    balances: Math.max(0, batch.rows - accounts - changes),
    budgetLines,
    other: changes - budgetLines,
  };
}

/** The profile answers no file holds for certain, asked at the end only when they are not saved. */
export type LeftOutAnswer = "salary" | "takeHome" | "region" | "age";

const has = (amount: number | null | undefined) => (amount ?? 0) > 0;

export function leftOutAnswers(
  profile: {
    readonly country?: string | null;
    readonly annualSalary?: number | null;
    readonly monthlyTakeHome?: number | null;
    readonly taxRegion?: string | null;
    readonly birthYear?: number | null;
  } | null,
): Array<LeftOutAnswer> {
  const age: Array<LeftOutAnswer> = profile?.birthYear ? [] : ["age"];
  if (!usesUkRules(profile?.country)) {
    return [...(has(profile?.monthlyTakeHome) ? [] : (["takeHome"] as const)), ...age];
  }
  return [
    ...(has(profile?.annualSalary) ? [] : (["salary"] as const)),
    ...(profile?.taxRegion ? [] : (["region"] as const)),
    ...age,
  ];
}
