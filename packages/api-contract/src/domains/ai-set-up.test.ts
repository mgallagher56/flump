import { describe, expect, it } from "vite-plus/test";
import {
  aiSetUpScreen,
  aiSetUpStep,
  arrivingCounts,
  furthestAiSetUpScreen,
  isAiSetUpOpen,
  leftOutAnswers,
  openAiSetUpImport,
} from "./ai-set-up.js";
import type { AiSetUpFacts } from "./ai-set-up.js";

const facts = (over: Partial<AiSetUpFacts> = {}): AiSetUpFacts => ({
  agreed: true,
  plus: true,
  dataSets: ["accounts"],
  apps: [],
  imports: [],
  setUpDone: false,
  ...over,
});
const batch = (status: "staged" | "committed" | "reverted", stillArriving = false) => ({
  batchId: "11111111-1111-4111-8111-111111111111",
  status,
  stillArriving,
});

describe("whether set-up with an AI app is offered", () => {
  it("needs all four areas, and is not offered while the flags are unknown", () => {
    expect(isAiSetUpOpen(["aiSetUp", "connectAi", "imports", "plus"])).toBe(true);
    expect(isAiSetUpOpen(["connectAi", "imports", "plus"])).toBe(false);
    expect(isAiSetUpOpen(["aiSetUp", "connectAi", "imports"])).toBe(false);
    expect(isAiSetUpOpen(null)).toBe(false);
  });
});

describe("the screen someone has got to", () => {
  it("goes from the app to the price, the data, the connection and the file", () => {
    expect(furthestAiSetUpScreen(facts({ agreed: false }))).toBe("app");
    expect(furthestAiSetUpScreen(facts({ plus: false }))).toBe("before");
    expect(furthestAiSetUpScreen(facts({ dataSets: [] }))).toBe("data");
    expect(furthestAiSetUpScreen(facts())).toBe("connect");
    expect(furthestAiSetUpScreen(facts({ apps: [{ status: "pending" }] }))).toBe("connect");
    expect(furthestAiSetUpScreen(facts({ apps: [{ status: "approved" }] }))).toBe("send");
  });

  it("explains where the file goes to someone who has Plus and a connected app already", () => {
    expect(furthestAiSetUpScreen(facts({ agreed: false, apps: [{ status: "approved" }] }))).toBe(
      "app",
    );
  });

  it("shows figures that have come in first, on any device", () => {
    const elsewhere = { agreed: false, plus: true };
    expect(furthestAiSetUpScreen(facts({ ...elsewhere, imports: [batch("staged", true)] }))).toBe(
      "arriving",
    );
    expect(furthestAiSetUpScreen(facts({ ...elsewhere, imports: [batch("staged")] }))).toBe(
      "check",
    );
  });

  it("asks what the file left out once saved, and only while set-up is unfinished", () => {
    const imports = [batch("committed")];
    expect(furthestAiSetUpScreen(facts({ imports }))).toBe("finish");
    expect(furthestAiSetUpScreen(facts({ imports, setUpDone: true }))).toBe("connect");
    expect(furthestAiSetUpScreen(facts({ imports: [batch("reverted")] }))).toBe("connect");
  });

  it("goes back to an earlier screen, never forward past the furthest", () => {
    const ready = facts({ apps: [{ status: "approved" }] });
    expect(aiSetUpScreen(ready, "data")).toBe("data");
    expect(aiSetUpScreen(ready, "finish")).toBe("send");
    expect(aiSetUpScreen(ready, "nonsense")).toBe("send");
    expect(aiSetUpScreen(ready, null)).toBe("send");
    expect(aiSetUpScreen(facts({ imports: [batch("staged")] }), "connect")).toBe("check");
  });

  it("counts four steps in set-up and three later", () => {
    expect(aiSetUpStep("app", false)).toBeNull();
    expect(aiSetUpStep("before", false)).toBeNull();
    expect(aiSetUpStep("connect", false)).toEqual({ step: 1, of: 4 });
    expect(aiSetUpStep("arriving", false)).toEqual({ step: 2, of: 4 });
    expect(aiSetUpStep("check", true)).toEqual({ step: 3, of: 3 });
    expect(aiSetUpStep("finish", false)).toEqual({ step: 4, of: 4 });
  });
});

describe("what has come in", () => {
  it("finds the newest import still open", () => {
    expect(openAiSetUpImport([batch("committed"), batch("staged", true)])).toEqual(
      batch("staged", true),
    );
    expect(openAiSetUpImport([batch("committed")])).toBeNull();
  });

  it("splits the rows into accounts, balances, budget lines and the rest", () => {
    // 105 rows: 5 accounts, 14 budget lines and 2 goals leave 84 balances.
    expect(
      arrivingCounts({
        rows: 105,
        holds: { accounts: ["Current account"], accountCount: 5, from: "2025-01", to: "2026-12" },
        changeKinds: [
          { kind: "budget_entry", count: 14 },
          { kind: "savings_goal", count: 2 },
        ],
      }),
    ).toEqual({ accounts: 5, balances: 84, budgetLines: 14, other: 2 });
    expect(arrivingCounts({ rows: 0, holds: null, changeKinds: [] })).toEqual({
      accounts: 0,
      balances: 0,
      budgetLines: 0,
      other: 0,
    });
  });
});

describe("what a file left out", () => {
  it("asks only for what is not saved", () => {
    expect(leftOutAnswers(null)).toEqual(["salary", "region", "age"]);
    expect(leftOutAnswers({ country: "GB", annualSalary: 32_000 })).toEqual(["region", "age"]);
    expect(leftOutAnswers({ annualSalary: 32_000, taxRegion: "ENGLAND", birthYear: 1992 })).toEqual(
      [],
    );
  });

  it("asks for take-home pay outside the UK, and no UK tax question", () => {
    expect(leftOutAnswers({ country: "IE" })).toEqual(["takeHome", "age"]);
    expect(leftOutAnswers({ country: "IE", monthlyTakeHome: 2000 })).toEqual(["age"]);
  });
});
