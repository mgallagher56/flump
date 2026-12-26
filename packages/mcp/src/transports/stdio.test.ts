import { McpInputResponse } from "@flump/api-contract";
import { buildFlumpAiContextPack } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it, vi } from "vite-plus/test";
import type { McpScope } from "../auth/scopes.js";
import { shortId, shortIdKey } from "../short-ids.js";
import { connectTestClient, TEST_TOKEN } from "../testing/client.js";
import {
  INPUT_REUSE_MS,
  localScopes,
  PAT_REJECTED_MESSAGE,
  PatRejectedError,
  runStdio,
  toEngineInput,
} from "./stdio.js";

// Built at run time: a token-shaped literal in a public repository trips secret scanners.
const PAT = ["flump", "pat", "0".repeat(32)].join("_");
const ACCOUNT_ID = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c11";
// A sample id, also built at run time (a hex literal beside the word "token" reads as a key).
const TOKEN_ID = [ACCOUNT_ID.slice(0, 24), "0".repeat(11), "1"].join("");

// The real GET /v1/mcp/input shape (McpInputResponse) for an anonymised token.
const okInput = {
  token: {
    id: TOKEN_ID,
    scopes: ["mcp:read:anonymized"],
    anonymizeInstitutions: true,
  },
  input: {
    baseline: {
      userId: "anonymous-user",
      taxYear: "2026/27",
      ukRegion: "ENGLAND_NI_WALES",
      employmentStatus: "PAYE",
      annualGrossSalary: 42_000,
      annualBonusOrSideIncome: 0,
      pensionContributionPct: 5,
      employerPensionMatchPct: 3,
      isSalarySacrifice: false,
      studentLoanPlan: "NONE",
      propertyOwnershipSharePct: 100,
      financialStage: "STAGE_2_BUFFER_BUILD",
      enabledModules: ["accounts", "budget"],
    },
    profileFacts: {
      annualSalary: 42_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      pensionPercent: 5,
      isSalarySacrifice: false,
      housingStatus: "renting",
      monthlyHousingCost: 950,
      mortgageType: null,
      propertyOwnershipShare: null,
    },
    netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
    accounts: [
      {
        id: ACCOUNT_ID,
        name: "Current Account #1",
        type: "Current",
        balance: 4000,
        interestRate: 1.5,
        monthlyContribution: null,
        termMonths: null,
        fixedRateEndDate: null,
        currency: "GBP",
        isCurrent: true,
      },
    ],
    accountDetails: [
      { accountId: ACCOUNT_ID, year: 2026, month: 9, value: 3900, source: "manual" },
    ],
    budgetEntries: [
      {
        id: "b1",
        category: "Housing",
        name: "Housing #1",
        amount: 950,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
      },
    ],
    taxRecords: [
      {
        id: "t1",
        type: "income",
        source: "rental",
        category: "rental_income",
        name: "",
        amount: 800,
        frequency: "monthly",
        date: "2026-04-06",
        endDate: null,
        notes: null,
      },
    ],
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Runs the server against `body` and returns a connected client. */
const connectClient = async (body: unknown) => {
  const client = new Client({ name: "stdio-test", version: "0.0.0" });
  const fetchImpl = vi.fn<typeof fetch>(async () => json(body));
  const clock = { now: 1_000_000 };
  await runStdio(
    { FLUMP_PAT: PAT },
    fetchImpl,
    async (server) => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      await server.connect(serverSide);
      await client.connect(clientSide);
    },
    undefined,
    () => clock.now,
  );
  return { client, fetchImpl, clock };
};

type ToolCallResult = Awaited<ReturnType<Client["callTool"]>>;

const textOf = (result: ToolCallResult) =>
  CallToolResultSchema.parse(result)
    .content.map((block) => (block.type === "text" ? block.text : ""))
    .join("\n");

const currencyOf = async (body: unknown) => {
  const { client } = await connectClient(body);
  const answer = await client.callTool({ name: "list_accounts", arguments: {} });
  return textOf(answer);
};

const snapshotOf = async (body: unknown): Promise<object> => {
  const { client } = await connectClient(body);
  const answer = await client.callTool({ name: "get_financial_snapshot", arguments: {} });
  const snapshot: object = JSON.parse(textOf(answer));
  return snapshot;
};

const names = async (body: unknown) => {
  const { client } = await connectClient(body);
  return (await client.listTools()).tools.map((tool) => tool.name);
};

const figures = async (call: (name: string) => Promise<unknown>) => {
  const snapshot = (await call("get_financial_snapshot")) as {
    result: { netWorthGbp: number };
  };
  const picture = (await call("get_retirement_picture")) as {
    result: Record<string, unknown>;
    missing: Array<unknown>;
  };
  return {
    netWorth: snapshot.result.netWorthGbp,
    retirement: picture.result,
    missing: picture.missing,
  };
};

describe("runStdio", () => {
  it("rejects a missing FLUMP_PAT without calling the API", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(runStdio({}, fetchImpl)).rejects.toThrow(PatRejectedError);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(PAT_REJECTED_MESSAGE).toBe(
      "Personal access token rejected. Create a new one in Flump under AI connections.",
    );
  });

  for (const status of [401, 403, 404, 500]) {
    it(`rejects a ${status} response and connects nothing`, async () => {
      const fetchImpl = vi.fn<typeof fetch>(async () => json({}, status));
      const connect = vi.fn();
      await expect(runStdio({ FLUMP_PAT: PAT }, fetchImpl, connect)).rejects.toThrow(
        PatRejectedError,
      );
      expect(connect).not.toHaveBeenCalled();
    });
  }

  it.each([
    "http://api.example.test",
    "http://localhost.example.test:4000",
    "http://127.0.0.1@example.test",
    "ftp://localhost",
    "api.example.test",
  ])("refuses the address %s without sending the token", async (url) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const connect = vi.fn();
    const error: unknown = await runStdio(
      { FLUMP_PAT: PAT, FLUMP_API_URL: url },
      fetchImpl,
      connect,
    ).catch((error_: unknown) => error_);
    expect(error).toEqual(
      new Error("FLUMP_API_URL must start with https://, or be http:// on this computer."),
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it.each([
    "https://api.example.test",
    "http://localhost:4000",
    "http://127.0.0.1:4000",
    "http://[::1]:4000",
  ])("calls the API at %s", async (url) => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(okInput));
    await runStdio({ FLUMP_PAT: PAT, FLUMP_API_URL: url }, fetchImpl, vi.fn());
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(`${url}/v1/mcp/input`);
  });

  it("rejects when the API is unreachable", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new Error("ECONNREFUSED");
    });
    const connect = vi.fn();
    await expect(runStdio({ FLUMP_PAT: PAT }, fetchImpl, connect)).rejects.toThrow(
      /Could not reach Flump API at/,
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("keeps the transport failure as the cause of an unreachable or off-contract API", async () => {
    const unreachable = vi.fn<typeof fetch>(async () => {
      throw new Error("ECONNREFUSED");
    });
    await expect(runStdio({ FLUMP_PAT: PAT }, unreachable, vi.fn())).rejects.toMatchObject({
      cause: expect.objectContaining({ kind: "unavailable" }),
    });
    const offContract = vi.fn<typeof fetch>(
      async () => new Response("<html>oops</html>", { status: 200 }),
    );
    await expect(runStdio({ FLUMP_PAT: PAT }, offContract, vi.fn())).rejects.toMatchObject({
      cause: expect.objectContaining({ kind: "bad-response" }),
    });
  });

  it("sends the PAT as a bearer token and connects on 2xx", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(okInput));
    const connect = vi.fn();
    await runStdio(
      { FLUMP_PAT: PAT, FLUMP_API_URL: "https://api.example.test" },
      fetchImpl,
      connect,
    );
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.example.test/v1/mcp/input",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${PAT}` }),
      }),
    );
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("answers in the currency the backend sends, and in pounds for a backend that sends none", async () => {
    expect(await currencyOf({ ...okInput, currency: "EUR" })).toContain('"currency":"EUR"');
    expect(await currencyOf(okInput)).toContain('"currency":"GBP"');
  });

  it("follows a change of country while it runs", async () => {
    const { client, fetchImpl, clock } = await connectClient(okInput);
    fetchImpl.mockImplementation(async () => json({ ...okInput, currency: "EUR" }));
    clock.now += 60_000;
    const answer = await client.callTool({ name: "list_accounts", arguments: {} });
    expect(textOf(answer)).toContain('"currency":"EUR"');
  });

  it("rejects on timeout, passes an abort signal and never connects", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException("The operation timed out", "TimeoutError");
    });
    const connect = vi.fn();
    await expect(runStdio({ FLUMP_PAT: PAT }, fetchImpl, connect)).rejects.toThrow(
      /Could not reach Flump API/,
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("rejects a 200 response with a non-JSON body", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () => new Response("<html>oops</html>", { status: 200 }),
    );
    const connect = vi.fn();
    await expect(runStdio({ FLUMP_PAT: PAT }, fetchImpl, connect)).rejects.toThrow(
      /does not match the contract/,
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("rejects a 200 whose body is not a McpInputResponse (a context pack, or a wrong type)", async () => {
    const bodies = [
      { pack: { baseline: { userId: "user-1" } }, markdown: "# FLUMP" },
      { token: okInput.token },
      { ...okInput, input: { ...okInput.input, netWorthBasis: { countProperty: "yes" } } },
      { ...okInput, token: { ...okInput.token, anonymizeInstitutions: null } },
    ];
    for (const body of bodies) {
      const connect = vi.fn();
      await expect(runStdio({ FLUMP_PAT: PAT }, async () => json(body), connect)).rejects.toThrow(
        /does not match the contract/,
      );
      expect(connect).not.toHaveBeenCalled();
    }
  });

  it("hands the parsed input to the engine unchanged, tax records and history included", () => {
    const parsed = McpInputResponse.parse(okInput);
    const input = toEngineInput(parsed.input);
    expect(input).toEqual(okInput.input);
    // The engine accepts it as it is: the same figures the remote server would compute from.
    const pack = buildFlumpAiContextPack(input, { anonymizeInstitutions: true });
    expect(pack.portfolio.totalLiquidCash).toBe(4000);
    expect(pack.taxSummary.selfAssessmentLedgerSummary).toBeDefined();
  });

  it("keeps the unsaved-figure list, so the local pack leaves unsaved pension rates out", () => {
    const body = {
      ...okInput,
      input: {
        ...okInput.input,
        baseline: { ...okInput.input.baseline, notSet: ["pensionContributionPct"] },
      },
    };
    const input = toEngineInput(McpInputResponse.parse(body).input);
    const pack = buildFlumpAiContextPack(input, { anonymizeInstitutions: true });
    expect(pack.baseline).not.toHaveProperty("pensionContributionPct");
  });

  it("never runs with the staging scope, and drops scopes it does not know", () => {
    expect(localScopes(["mcp:read:anonymized", "mcp:simulate", "write:stage", "admin"])).toEqual([
      "mcp:read:anonymized",
    ]);
  });

  it("answers read tools from the fetched input, one request per few seconds", async () => {
    const { client, fetchImpl, clock } = await connectClient(okInput);
    const result = await client.callTool({ name: "list_accounts", arguments: {} });
    expect(result.isError).not.toBe(true);
    expect(textOf(result)).toContain("4000");
    // A tool that makes several provider reads, straight after start: still the one request.
    const snapshot = await client.callTool({ name: "get_financial_snapshot", arguments: {} });
    expect(snapshot.isError).not.toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // Later calls read fresh data, once per tool call rather than once per provider read.
    clock.now += INPUT_REUSE_MS;
    await client.callTool({ name: "get_financial_snapshot", arguments: {} });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const tax = await client.callTool({
      name: "list_tax_records",
      arguments: { taxYear: "2026/27" },
    });
    expect(tax.isError).not.toBe(true);
    expect(textOf(tax)).toContain("800");
  });

  it("does not keep a failed read: the next tool call asks again", async () => {
    const client = new Client({ name: "stdio-test", version: "0.0.0" });
    const clock = { now: 1_000_000 };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(okInput))
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValue(json(okInput));
    await runStdio(
      { FLUMP_PAT: PAT },
      fetchImpl,
      async (server) => {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
        await server.connect(serverSide);
        await client.connect(clientSide);
      },
      undefined,
      () => clock.now,
    );
    clock.now += INPUT_REUSE_MS;
    const failed = await client.callTool({ name: "list_accounts", arguments: {} });
    expect(failed.isError).toBe(true);
    const retried = await client.callTool({ name: "list_accounts", arguments: {} });
    expect(retried.isError).not.toBe(true);
    expect(textOf(retried)).toContain("4000");
  });

  // The 20 s limit covers CI machine load (three in-process servers, each its own input), not the code.
  it("lists the retirement tools for everyone, whatever retirementAvailable says (owner, 20 Nov 2026)", async () => {
    const absent = await names(okInput);
    expect(absent).toContain("list_accounts");
    expect(absent).toContain("get_retirement_picture");
    const refused = await names({ ...okInput, retirementAvailable: false });
    expect(refused).toContain("get_retirement_picture");
    const allowed = await names({ ...okInput, retirementAvailable: true });
    expect(allowed).toContain("get_retirement_picture");
  }, 20_000);

  it("leaves the business tool out, whose records its input never holds", async () => {
    expect(await names(okInput)).not.toContain("list_business");
  }, 20_000);

  it("leaves out the tools of areas still being rolled out, whose state its input never says", async () => {
    const listed = await names(okInput);
    for (const tool of [
      "get_pay_history",
      "get_tax_allowances",
      "get_year_plan",
      "get_year_history",
    ]) {
      expect(listed).not.toContain(tool);
    }
  }, 20_000);

  it("leaves the UK tax and retirement tools out for a person outside the UK", async () => {
    const abroad = {
      ...okInput,
      input: {
        ...okInput.input,
        profileFacts: { ...okInput.input.profileFacts, ukRules: false },
      },
    };
    const listed = await names(abroad);
    expect(listed).toContain("list_accounts");
    expect(listed).not.toContain("get_tax_year_position");
    expect(listed).not.toContain("get_retirement_picture");
  }, 20_000);

  it("applies the token's own scopes: a token without a read scope reads nothing", async () => {
    const { client } = await connectClient({
      ...okInput,
      token: { ...okInput.token, scopes: ["write:stage"] },
    });
    const result = await client.callTool({ name: "list_accounts", arguments: {} });
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain("4000");
  });

  it("never includes the PAT in thrown errors", async () => {
    const failures: Array<typeof fetch> = [
      async () => {
        throw new Error(`boom ${PAT}`);
      },
      async () => json({}, 401),
      async () => new Response("nope", { status: 200 }),
      async () => json({ baseline: {} }),
    ];
    for (const fetchImpl of failures) {
      const err: unknown = await runStdio({ FLUMP_PAT: PAT }, fetchImpl, vi.fn()).catch(
        (error: unknown) => error,
      );
      expect(err).toBeInstanceOf(Error);
      expect(String(err instanceof Error ? err.message : undefined)).not.toContain(PAT);
    }
  });

  it("works Breathing room out from the person's saved choices", async () => {
    const ISA_ID = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c23";
    const rent = okInput.input.budgetEntries[0];
    const input = {
      ...okInput.input,
      // No salary, so no take-home line joins the budget.
      profileFacts: { ...okInput.input.profileFacts, annualSalary: null, monthlyHousingCost: null },
      accounts: [
        okInput.input.accounts[0],
        { ...okInput.input.accounts[0], id: ISA_ID, type: "Investment", balance: 5500 },
      ],
      budgetEntries: [
        rent,
        { ...rent, id: "lodger", category: "income", amount: 450, isIncome: true },
      ],
    };
    // Nothing chosen, or a backend that sends no choices: (4,000 + 5,500) / rent 950 = 10.
    expect(await snapshotOf({ ...okInput, input })).toHaveProperty(
      "result.emergencyRunwayMonths",
      10,
    );
    // The ISA left out and the lodger's 450 kept: 4,000 / (950 - 450 = 500) = 8.
    const breathingRoomChoices = { excludedAccountIds: [ISA_ID], keptIncomeIds: ["lodger"] };
    const chosen = { ...okInput, input: { ...input, breathingRoomChoices } };
    expect(await snapshotOf(chosen)).toHaveProperty("result.emergencyRunwayMonths", 8);
  });

  it("gives the same net worth and retirement figures through the wire as directly", async () => {
    const PENSION_ID = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c21";
    const JOINT_ID = "6f1c6a4e-5b0e-4a63-9d0a-3f2f2a9d1c22";
    const token = {
      id: TOKEN_ID,
      scopes: ["mcp:read:full"] satisfies Array<McpScope>,
    };
    // Age 60 this year, whatever year the test runs in.
    const birthYear = new Date().getUTCFullYear() - 60;
    const wireInput = {
      ...okInput.input,
      accounts: [
        { ...okInput.input.accounts[0], id: PENSION_ID, type: "Pension", balance: 100_000 },
        {
          ...okInput.input.accounts[0],
          id: JOINT_ID,
          type: "Saving",
          balance: 40_000,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
      accountDetails: [],
      retirementPlan: {
        retirementAge: 60,
        planToAge: 80,
        target: { kind: "typed", yearlyAmount: 20_000 },
        housingOverride: null,
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 11_000,
        statePensionQualifyingYears: null,
        growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 },
        inflationRate: 0.02,
        cashSavingsNominalRate: 0.02,
        realRentGrowthRate: 0,
        excludedAccountIds: [],
      },
      birthYear,
    };
    const body = {
      token: { ...token, anonymizeInstitutions: false },
      retirementAvailable: true,
      input: wireInput,
    };
    const parsed = McpInputResponse.parse(body);
    expect(parsed.input.accounts[1]).toMatchObject({ ownership: "joint", sharePercent: 50 });

    const local = await connectClient(body);
    const direct = await connectTestClient(wireInput as BuildContextPackInput, {
      token: { ...TEST_TOKEN, scopes: token.scopes, anonymizeInstitutions: false },
    });
    const viaWire = await figures(async (name) =>
      JSON.parse(textOf(await local.client.callTool({ name, arguments: {} }))),
    );
    const viaDirect = await figures((name) => direct.callJson(name, {}));
    await direct.close();

    // Pension £100,000 plus half of the £40,000 joint saver.
    expect(viaWire.netWorth).toBe(120_000);
    expect(viaWire.retirement.currentCountedPotGbp).toBe(120_000);
    expect(viaWire.retirement.retirementAge).toBe(60);
    expect(viaWire.missing).toEqual([]);
    expect(viaWire).toEqual(viaDirect);
  });
});

const connectWith = async (
  fetchImpl: typeof fetch,
  clock = { now: 1_000_000 },
  env: Record<string, string> = { FLUMP_PAT: PAT },
) => {
  const client = new Client({ name: "stdio-test", version: "0.0.0" });
  await runStdio(
    env,
    fetchImpl,
    async (server) => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      await server.connect(serverSide);
      await client.connect(clientSide);
    },
    undefined,
    () => clock.now,
  );
  return client;
};

const listText = async (client: Client) => {
  const result = await client.callTool({ name: "list_accounts", arguments: {} });
  return CallToolResultSchema.parse(result)
    .content.map((b) => (b.type === "text" ? b.text : ""))
    .join("");
};

describe("runStdio details", () => {
  it("names its rejection error PatRejectedError, the name a log line shows", () => {
    expect(new PatRejectedError().name).toBe("PatRejectedError");
  });

  it("calls the local API by default", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(okInput));
    await runStdio({ FLUMP_PAT: PAT }, fetchImpl, vi.fn());
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("http://localhost:4000/v1/mcp/input");
  });

  it("names the request id when the API's answer does not match the contract", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ baseline: {} }), {
          status: 200,
          headers: { "content-type": "application/json", "x-request-id": "req-42" },
        }),
    );
    const err: unknown = await runStdio({ FLUMP_PAT: PAT }, fetchImpl, vi.fn()).catch(
      (error: unknown) => error,
    );
    expect(err).toMatchObject({ message: expect.stringContaining("req-42") });
  });

  it.each([
    ["hides account names from a person who keeps their details hidden", true],
    ["shows account names to a person who shares their details", false],
  ])("%s", async (_name, anonymizeInstitutions) => {
    const [account] = okInput.input.accounts;
    const client = await connectWith(async () =>
      json({
        token: { ...okInput.token, anonymizeInstitutions },
        input: { ...okInput.input, accounts: [{ ...account, name: "Harbour Bank joint" }] },
      }),
    );
    const text = await listText(client);
    expect(text).toContain(shortId(TOKEN_ID, "acc", ACCOUNT_ID));
    expect(text.includes("Harbour Bank joint")).toBe(!anonymizeInstitutions);
  });

  it("keys short ids on the token id, as the remote server does", async () => {
    const client = await connectWith(async () => json(okInput));
    expect(await listText(client)).toContain(shortId(TOKEN_ID, "acc", ACCOUNT_ID));
  });

  it("keys short ids on the local user when the token has no id", async () => {
    const body = { ...okInput, token: { ...okInput.token, id: null } };
    const client = await connectWith(async () => json(body));
    expect(await listText(client)).toContain(
      shortId(shortIdKey({ userId: "local-user" }), "acc", ACCOUNT_ID),
    );
  });

  it("an older read failing late does not throw away a newer one still being reused", async () => {
    // Reads: #1 at start (ok). Then, past the reuse window, read #2 starts and stays pending.
    // Past the window again, read #3 starts. #2 then fails. A call straight after must reuse #3
    // (still inside its window), so no fourth request is made.
    const clock = { now: 1_000_000 };
    let failSecond!: () => void;
    let secondStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      secondStarted = resolve;
    });
    let calls = 0;
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      calls++;
      if (calls === 2) {
        secondStarted();
        await new Promise<void>((resolve) => {
          failSecond = resolve;
        });
        return json({}, 503);
      }
      return json(okInput);
    });
    const client = await connectWith(fetchImpl, clock);
    clock.now += INPUT_REUSE_MS;
    const second = client.callTool({ name: "list_accounts", arguments: {} });
    await started;
    clock.now += INPUT_REUSE_MS;
    await client.callTool({ name: "list_accounts", arguments: {} });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    failSecond();
    expect((await second).isError).toBe(true);
    await client.callTool({ name: "list_accounts", arguments: {} });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
