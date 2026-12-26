import { existingUserSwitches, HOMEOWNER, RENTER } from "../../../../apps/e2e/support/personas";
/**
 * Writes the run's starting data through the real backend's own API, as each person:
 *   seed.ts start      opens the areas that are off by default, then sets up Alex and Sam
 *   seed.ts household  Alex invites Sam and Sam accepts, which people do on the website
 *   seed.ts closed     closes those areas again, for pictures the public will see
 * Called by verify-phone. Journeys do everything else on the phone itself.
 */
import type { AdminFeatureListResponse } from "../../../../packages/api-contract/src/domains/features";
import { getUkCalendarDate } from "../../../../packages/format/src/index";
import { requireEnv } from "../../verify-flump/scripts/env.ts";
import type { PersonKey } from "./people.ts";

const backendUrl = requireEnv("BACKEND_URL");
const outsideUrl = requireEnv("OUTSIDE_URL");

/** Off by default in the backend, and on for everyone in a run. */
const AREAS = ["business", "homeCharts", "splitCosts", "yourYear"] as const;

/** Alex's balances: month, current account, savings, car loan. Net worth is the first two less the third. */
function alexMonths(): Array<[string, number, number, number]> {
  const thisMonth = getUkCalendarDate(new Date()).slice(0, 7);
  const year = Number(thisMonth.slice(0, 4));
  return [
    [`${year - 2}-12`, 1000, 4000, 6000], // -1,000
    [`${year - 1}-03`, 1000, 4500, 5500], // 0
    [`${year - 1}-06`, 1000, 5500, 5000], // 1,500
    [`${year - 1}-09`, 1200, 6300, 4700], // 2,800
    [`${year - 1}-12`, 1500, 7000, 4500], // 4,000
    [thisMonth, 2000, 12_000, 3000], // 11,000
  ];
}

async function as(person: PersonKey) {
  const minted = await fetch(`${outsideUrl}/verify/token/${person}`, { method: "POST" });
  const { token } = (await minted.json()) as { token: string };
  return async <T>(
    method: string,
    path: string,
    body?: object,
    version?: string | null,
  ): Promise<T> => {
    const res = await fetch(`${backendUrl}/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(version && { "if-match": `"${version}"` }),
      },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`${person}: ${method} ${path} answered ${res.status} ${await res.text()}`);
    }
    return (await res.json()) as T;
  };
}

type Call = Awaited<ReturnType<typeof as>>;

async function agreeToTerms(call: Call) {
  const path = "/user-profile/terms-acceptance";
  const { terms, privacyNotice } = await call<
    Record<"terms" | "privacyNotice", { version: string }>
  >("GET", path);
  await call("POST", path, {
    termsVersion: terms.version,
    privacyNoticeVersion: privacyNotice.version,
  });
}

type Profile = Parameters<typeof existingUserSwitches>[0] & { firstName: string };

async function setUp(person: PersonKey, profile: Profile): Promise<Call> {
  const call = await as(person);
  await agreeToTerms(call);
  await call("PATCH", "/user-profile", {
    ...profile,
    ...existingUserSwitches(profile),
    country: "GB",
    onboardingCompleted: true,
  });
  return call;
}

async function setAreas(owner: Call, state: "on" | "off") {
  const { features } = await owner<AdminFeatureListResponse>("GET", "/features/admin");
  for (const area of AREAS) {
    const saved = features.find(({ key }) => key === area)?.updatedAt;
    await owner("PUT", `/features/admin/${area}/state`, { state }, saved);
  }
}

async function start() {
  const owner = await as("owner");
  await agreeToTerms(owner);
  await setAreas(owner, "on");

  // Alex has chosen both pages in "Add or remove features". Sam has chosen neither.
  const alex = await setUp("alex", {
    ...HOMEOWNER.profile,
    firstName: "Alex",
    enabledPages: ["accounts", "budget", "savings", "business", "splitCosts"],
  });
  const ids: Array<string> = [];
  for (const account of [
    { name: "Current account", type: "Current", balance: 2000 },
    { name: "Easy access savings", type: "Saving", balance: 12_000 },
    { name: "Car loan", type: "Loan", balance: 3000 },
  ]) {
    ids.push((await alex<{ id: string }>("POST", "/accounts", { ...account, currency: "GBP" })).id);
  }
  for (const [month, ...values] of alexMonths()) {
    await alex("PUT", `/snapshots/${month}`, {
      values: ids.map((accountId, i) => ({ accountId, value: values[i] })),
      complete: true,
    });
  }
  for (const line of HOMEOWNER.budget) {
    await alex("POST", "/budget-entries", {
      frequency: "monthly",
      isIncome: false,
      isEssential: false,
      ...line,
    });
  }
  await setUp("sam", { ...RENTER.profile, firstName: "Sam" });
}

async function household() {
  const { token } = await (await as("alex"))<{ token: string }>("POST", "/household/invitations");
  await (
    await as("sam")
  )("POST", "/household/invitations/accept", { token });
}

const STEPS = { start, household, closed: async () => setAreas(await as("owner"), "off") };

const isStep = (name: string | undefined): name is keyof typeof STEPS =>
  name !== undefined && Object.hasOwn(STEPS, name);

const what = process.argv[2];
if (!isStep(what)) {
  throw new Error(`usage: seed.ts ${Object.keys(STEPS).join("|")}`);
}
await STEPS[what]();
console.log(`seeded: ${what}`);
