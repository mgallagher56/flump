/**
 * @jest-environment node
 */
/**
 * `GET /v1/retirement-plan` (E12 S21): the owner, renter and pension-only households' saved plans,
 * the default plan for the rest, the person's id in each as the backend sends it, and the years of
 * birth the page reads. The plans hold the same values as the app's tests'
 * (`src/features/retirement/retirementTestData.ts`), written out by hand here since nothing in the
 * app imports from e2e/ and that file imports React Native.
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ErrorResponse,
  etagFor,
  RetirementPlanResponse,
  UserProfileResponse,
} from "@flump/api-contract";
import {
  cannedRetirementPlan,
  HOMEOWNER_BIRTH_YEAR,
  OWNER_RETIREMENT_PLAN,
  PENSION_ONLY_RETIREMENT_PLAN,
  RENTER_BIRTH_YEAR,
  RENTER_RETIREMENT_PLAN,
} from "./fixtures";
import { parseBody, stringField } from "./parse-body";
import { startFixtureServer } from "./server";
import type { FixtureServer } from "./server";
import { newSigningKey } from "./tokens";

const signingKey = newSigningKey();
const CLIENT_ID = "client_e2e_retirement";
const REDIRECT = "flump://auth/callback";

let server: FixtureServer;

beforeEach(async () => {
  server = await startFixtureServer({
    port: 0,
    clientId: CLIENT_ID,
    // 25 November 2026, 12:00 London.
    now: () => Date.UTC(2026, 10, 25, 12, 0, 0),
    signingKey,
  });
});

afterEach(async () => {
  await server.close();
});

/** Signs in through the stand-in and returns a fetch with the access token. */
async function signedIn() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: "code",
    provider: "authkit",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
  });
  const auth = await fetch(`${server.origin}/user_management/authorize?${query}`, {
    redirect: "manual",
  });
  const code = new URL(auth.headers.get("location") ?? "").searchParams.get("code") ?? "";
  const tokens = await fetch(`${server.origin}/user_management/authenticate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
    }),
  });
  const access_token = stringField(await tokens.json(), "access_token");
  return (path: string, init: { method?: string; body?: unknown; ifMatch?: string } = {}) =>
    fetch(`${server.origin}${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${access_token}`,
        ...(init.body !== undefined && { "content-type": "application/json" }),
        ...(init.ifMatch && { "if-match": init.ifMatch }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
}

async function readsFor(data: "owner" | "renter" | "pension-only" | "ok") {
  server.setScenario({ data });
  const api = await signedIn();
  const plan = RetirementPlanResponse.parse(await (await api("/v1/retirement-plan")).json()).plan;
  const profile = parseBody(UserProfileResponse, await (await api("/v1/user-profile")).json());
  return { plan, profile };
}

/** personas.ts's profile block for a persona. */
function personaProfile(name: string): string {
  const source = readFileSync(join(__dirname, "../../../e2e/support/personas.ts"), "utf8");
  const start = source.indexOf(`export const ${name}: Persona = {`);
  const at = source.indexOf("profile: {", start);
  return source.slice(at, source.indexOf("accounts:", at));
}

describe("GET /v1/retirement-plan", () => {
  it("each saved plan holds the app's tests' values", async () => {
    // retirementTestData.ts OWNER_PLAN, RENTER_PLAN and PENSION_ONLY_PLAN.
    const pick = ({ plan }: Awaited<ReturnType<typeof readsFor>>) => ({
      retirementAge: plan.retirementAge,
      planToAge: plan.planToAge,
      statePensionAge: plan.statePensionAge,
      statePensionQualifyingYears: plan.statePensionQualifyingYears,
      statePensionAnnualForecastGbp: plan.statePensionAnnualForecastGbp,
      target: plan.target,
      growthRates: plan.growthRates,
      inflationRate: plan.inflationRate,
    });
    const saved = {
      growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
      inflationRate: 0.025,
    };
    expect(pick(await readsFor("owner"))).toEqual({
      retirementAge: 65,
      planToAge: 90,
      statePensionAge: 67,
      statePensionQualifyingYears: 35,
      statePensionAnnualForecastGbp: null,
      target: { kind: "typed", yearlyAmount: 30_000 },
      ...saved,
    });
    expect(pick(await readsFor("renter"))).toEqual({
      retirementAge: 68,
      planToAge: 95,
      statePensionAge: 68,
      statePensionQualifyingYears: null,
      statePensionAnnualForecastGbp: 11_500,
      target: null,
      ...saved,
    });
    expect(pick(await readsFor("pension-only"))).toEqual({
      retirementAge: 67,
      planToAge: 92,
      statePensionAge: null,
      statePensionQualifyingYears: null,
      statePensionAnnualForecastGbp: null,
      target: null,
      ...saved,
    });
  });

  it("the years of birth are personas.ts's ages on the 2026 clock", () => {
    // personas.ts: the renter is 29 and the home owner 44; 2026 - 29 = 1997 and 2026 - 44 = 1982.
    expect(personaProfile("RENTER")).toContain("birthYear: birthYear(29)");
    expect(personaProfile("HOMEOWNER")).toContain("birthYear: birthYear(44)");
    expect([RENTER_BIRTH_YEAR, HOMEOWNER_BIRTH_YEAR]).toEqual([1997, 1982]);
  });

  it.each([
    ["owner", OWNER_RETIREMENT_PLAN, HOMEOWNER_BIRTH_YEAR],
    ["renter", RENTER_RETIREMENT_PLAN, RENTER_BIRTH_YEAR],
    ["pension-only", PENSION_ONLY_RETIREMENT_PLAN, RENTER_BIRTH_YEAR],
  ] as const)(
    "%s: the saved plan, with the person's id, and the year of birth",
    async (data, fields, year) => {
      const { plan, profile } = await readsFor(data);
      expect(plan).toEqual(cannedRetirementPlan(profile.userId, fields).plan);
      expect(plan.userId).toBe(profile.userId);
      expect(plan.id).not.toBeNull();
      expect([plan.retirementAge, plan.planToAge]).toEqual([
        fields.retirementAge,
        fields.planToAge,
      ]);
      expect(profile.birthYear).toBe(year);
    },
  );

  it("any other household: the default plan the backend answers before the first save", async () => {
    const { plan, profile } = await readsFor("ok");
    expect(plan.userId).toBe(profile.userId);
    expect([plan.retirementAge, plan.planToAge, plan.target, plan.createdAt]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    // The backend's defaults (retirement.service.ts): 2%, 5% and 8% growth, 2% inflation.
    expect([plan.growthRates, plan.inflationRate]).toEqual([
      { lower: 0.02, middle: 0.05, higher: 0.08 },
      0.02,
    ]);
    expect(plan.id).toBeNull();
    expect(profile.birthYear).toBeNull();
  });

  it("refuses without a token, and answers 503 when the data is unavailable", async () => {
    expect((await fetch(`${server.origin}/v1/retirement-plan`)).status).toBe(401);
    const api = await signedIn();
    server.setScenario({ data: "unavailable" });
    expect((await api("/v1/retirement-plan")).status).toBe(503);
  });

  it("refuses a person who has not agreed to the terms, as every read", async () => {
    const api = await signedIn();
    server.setScenario({ terms: "required" });
    const res = await api("/v1/retirement-plan");
    expect(res.status).toBe(403);
    expect(stringField(await res.json(), "code")).toBe("terms_not_accepted");
  });
});

describe("PUT /v1/retirement-plan", () => {
  it("first save on the default plan needs no If-Match, stores it and increments retirementPlanWrites", async () => {
    server.setScenario({ data: "ok" });
    const api = await signedIn();
    const before = RetirementPlanResponse.parse(
      await (await api("/v1/retirement-plan")).json(),
    ).plan;
    expect(before.updatedAt).toBeNull();
    const put = await api("/v1/retirement-plan", {
      method: "PUT",
      body: { retirementAge: 65, planToAge: 90 },
    });
    expect(put.status).toBe(200);
    const saved = RetirementPlanResponse.parse(await put.json()).plan;
    expect([saved.retirementAge, saved.planToAge]).toEqual([65, 90]);
    expect(saved.id).not.toBeNull();
    expect(saved.updatedAt).not.toBeNull();
    expect(put.headers.get("etag")).toBe(etagFor(saved.updatedAt ?? ""));
    expect(server.stats().retirementPlanWrites).toBe(1);
    const after = RetirementPlanResponse.parse(
      await (await api("/v1/retirement-plan")).json(),
    ).plan;
    expect(after).toEqual(saved);
  });

  it("refuses If-Match on a default plan with 412 and writes nothing", async () => {
    server.setScenario({ data: "ok" });
    const api = await signedIn();
    const res = await api("/v1/retirement-plan", {
      method: "PUT",
      body: { retirementAge: 65, planToAge: 90 },
      ifMatch: etagFor("2026-11-01T09:00:00.000Z"),
    });
    expect(res.status).toBe(412);
    expect(ErrorResponse.parse(await res.json()).code).toBe("precondition_failed");
    expect(server.stats().retirementPlanWrites).toBe(0);
  });

  it("updates a saved plan with matching If-Match, advances updatedAt, preserves omitted fields and refuses stale If-Match", async () => {
    server.setScenario({ data: "owner" });
    const api = await signedIn();
    const before = RetirementPlanResponse.parse(
      await (await api("/v1/retirement-plan")).json(),
    ).plan;
    const beforeUpdatedAt = before.updatedAt ?? "";
    const put = await api("/v1/retirement-plan", {
      method: "PUT",
      body: { planToAge: 95 },
      ifMatch: etagFor(beforeUpdatedAt),
    });
    expect(put.status).toBe(200);
    const updated = RetirementPlanResponse.parse(await put.json()).plan;
    expect(updated.planToAge).toBe(95);
    expect(updated.retirementAge).toBe(before.retirementAge);
    expect(updated.realRentGrowthRate).toBe(before.realRentGrowthRate);
    expect(Date.parse(updated.updatedAt ?? "")).toBeGreaterThan(Date.parse(beforeUpdatedAt));
    expect(server.stats().retirementPlanWrites).toBe(1);

    // Reusing the old If-Match fails with 412 and leaves the plan at 95.
    const stale = await api("/v1/retirement-plan", {
      method: "PUT",
      body: { planToAge: 98 },
      ifMatch: etagFor(beforeUpdatedAt),
    });
    expect(stale.status).toBe(412);
    expect(server.stats().retirementPlanWrites).toBe(1);
    const after = RetirementPlanResponse.parse(
      await (await api("/v1/retirement-plan")).json(),
    ).plan;
    expect(after.planToAge).toBe(95);
  });

  it("rejects invalid bodies with 400 validation_failed and checks auth, terms and unavailable", async () => {
    server.setScenario({ data: "owner" });
    const api = await signedIn();
    const badAge = await api("/v1/retirement-plan", {
      method: "PUT",
      body: { retirementAge: 12 },
    });
    expect(badAge.status).toBe(400);
    expect(ErrorResponse.parse(await badAge.json()).code).toBe("validation_failed");
    const badOrder = await api("/v1/retirement-plan", {
      method: "PUT",
      body: { planToAge: 60 },
    });
    expect(badOrder.status).toBe(400);
    expect(server.stats().retirementPlanWrites).toBe(0);

    expect(
      (
        await fetch(`${server.origin}/v1/retirement-plan`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ planToAge: 95 }),
        })
      ).status,
    ).toBe(401);

    server.setScenario({ data: "unavailable" });
    expect(
      (await api("/v1/retirement-plan", { method: "PUT", body: { planToAge: 95 } })).status,
    ).toBe(503);

    server.setScenario({ data: "owner", terms: "required" });
    expect(
      (await api("/v1/retirement-plan", { method: "PUT", body: { planToAge: 95 } })).status,
    ).toBe(403);
  });
});
