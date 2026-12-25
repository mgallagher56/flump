import {
  AccountDetailListResponse,
  AccountGoalListResponse,
  AccountListResponse,
  AccountResponse,
  BudgetEntryListResponse,
  FEATURE_KEYS,
  FeatureListResponse,
  RetirementPlanResponse,
  UserProfileResponse,
  ViewAccessListResponse,
  WorkspaceResponse,
} from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createExampleFetch } from "./exampleFetch.js";

const BASE = "https://api.test.invalid/v1";
const now = () => new Date("2026-12-24T12:00:00.000Z");

function example(
  open: ReadonlyArray<FeatureKey> = FEATURE_KEYS,
  id: "renting" | "mortgage" = "renting",
) {
  const onSave = vi.fn();
  return { onSave, fetch: createExampleFetch({ id, open, now, onSave }) };
}

const read = async <T>(schema: { parse: (body: unknown) => T }, path: string, from = example()) =>
  schema.parse(await (await from.fetch(`${BASE}${path}`)).json());

const accountIds = async (id: "renting" | "mortgage") =>
  (await read(AccountListResponse, "/accounts", example(FEATURE_KEYS, id))).map((a) => a.id);

const openAreas = async (keys: ReadonlyArray<FeatureKey>) =>
  (await read(FeatureListResponse, "/features", example(keys))).features;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createExampleFetch", () => {
  it("never reaches the network, whatever is asked of it", async () => {
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    const { fetch } = example();
    for (const path of ["/accounts", "/user-profile", "/unknown", "/../accounts"]) {
      await fetch(`${BASE}${path}`);
      await fetch(`${BASE}${path}`, { method: "DELETE" });
    }
    await fetch("https://elsewhere.test.invalid/");
    expect(network).not.toHaveBeenCalled();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "patch"])("refuses %s and says so", async (method) => {
    const { fetch, onSave } = example();
    const answer = await fetch(`${BASE}/accounts`, { method });
    expect(answer.status).toBe(403);
    expect(await answer.json()).toMatchObject({ error: { code: "example_read_only" } });
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("says that nobody has view-only access, rather than that it could not be read", async () => {
    expect((await read(ViewAccessListResponse, "/view-access")).items).toEqual([]);
  });

  it("answers a read with the query taken off, and 404 for one it has nothing for", async () => {
    const { fetch, onSave } = example();
    expect((await fetch(`${BASE}/accounts?limit=5`)).status).toBe(200);
    expect((await fetch(`${BASE}/invoices`)).status).toBe(404);
    expect((await fetch(`${BASE}/toString`)).status).toBe(404);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("forecasts the full new State Pension, and counts no years nobody so young could have", async () => {
    // GOV.UK's full new State Pension for 2026/27 is 241.30 a week: 241.30 x 52 = 12,547.60.
    expect(await read(RetirementPlanResponse, "/retirement-plan")).toMatchObject({
      plan: { statePensionAnnualForecastGbp: 12_547.6, statePensionQualifyingYears: null },
    });
  });

  it("gives the website's one read the same rows as the lists, months and all", async () => {
    const workspace = await read(WorkspaceResponse, "/workspace");
    expect(workspace.accounts.items).toEqual(await read(AccountListResponse, "/accounts"));
    expect(workspace.budgetEntries.items).toEqual(
      await read(BudgetEntryListResponse, "/budget-entries"),
    );
    expect(workspace.profile).toEqual(await read(UserProfileResponse, "/user-profile"));
    expect(workspace.accounts.items.flatMap(({ details }) => details)).toHaveLength(
      (await read(AccountDetailListResponse, "/account-details")).length,
    );
  });

  it.each(["renting", "mortgage"] as const)("opens each of %s's accounts by itself", async (id) => {
    const from = example(FEATURE_KEYS, id);
    const goals = [];
    for (const account of await read(AccountListResponse, "/accounts", from)) {
      expect(await read(AccountResponse, `/accounts/${account.id}`, from)).toEqual(account);
      const own = await read(AccountGoalListResponse, `/accounts/${account.id}/goals`, from);
      expect(own.goals.every(({ accountId }) => accountId === account.id)).toBe(true);
      goals.push(...own.goals);
    }
    // Between them they hold every goal, none twice.
    expect(await read(AccountGoalListResponse, "/account-goals", from)).toEqual({ goals });
    expect(goals).toHaveLength(1);
  });

  it("records the six months before this one, ending at today's balances", async () => {
    const accounts = await read(AccountListResponse, "/accounts");
    const card = accounts.find((a) => a.type === "Credit Card");
    expect(card?.balance).toBe(-1000);
    const history = (await read(AccountDetailListResponse, "/account-details"))
      .filter((d) => d.accountId === card?.id)
      .map((d) => [d.year, d.month, d.value]);
    // 30.92 repaid a month, so November was 1,030.92 and June, six months back, 1,185.52.
    expect(history).toHaveLength(6);
    expect(history[0]).toEqual([2026, 6, -1185.52]);
    expect(history[5]).toEqual([2026, 11, -1030.92]);
  });

  it("keeps the same ids each time an example is opened, and none shared with another", async () => {
    expect(await accountIds("renting")).toEqual(await accountIds("renting"));
    const other = new Set(await accountIds("mortgage"));
    expect((await accountIds("renting")).filter((id) => other.has(id))).toEqual([]);
  });

  it("opens only the areas that are open to everyone and that it has figures for", async () => {
    expect(await openAreas(["budget", "business"])).toEqual(["budget"]);
    expect(await openAreas(FEATURE_KEYS)).not.toContain("workLog");
  });

  it("holds nobody's details, with set-up and the intros behind it", async () => {
    const profile = await read(UserProfileResponse, "/user-profile");
    expect(profile).toMatchObject({
      email: null,
      firstName: null,
      lastName: null,
      onboardingCompleted: true,
      setupChecklistDismissed: true,
      birthYear: 1997,
    });
    expect(profile.enabledPages).not.toContain("mortgage");
  });
});
