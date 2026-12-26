import { afterEach, describe, expect, it } from "vite-plus/test";
import { connectTestClient } from "../testing/client.js";
import type { TestHarness } from "../testing/client.js";
import { emptyUser } from "../testing/personas.js";
import {
  importSpreadsheetText,
  logWorkText,
  londonMonth,
  monthlyCheckInText,
  setUpFromSpreadsheetText,
} from "./import-prompts.js";

describe("import prompt text", () => {
  it("lists the account types stage_import accepts and keeps to bookkeeping", () => {
    const text = importSpreadsheetText("2026-11");
    expect(text).toContain("Credit Card");
    expect(text).toContain("Student Loan");
    expect(text).toContain("Do not suggest financial actions");
  });

  it("files an overdraft as a current account below zero, never as a type of its own", () => {
    const text = importSpreadsheetText("2026-11");
    expect(text).toContain(
      "An overdraft is not a type of its own: it is a `Current` account with a balance below zero.",
    );
    expect(text).not.toContain("`Overdraft`");
  });

  it("puts each numbered step on its own line", () => {
    expect(importSpreadsheetText("2026-11")).toMatch(/\n2\. Drop every month after 2026-11/);
    expect(monthlyCheckInText("2026-10", false)).toMatch(/\n2\. Ask me for the 2026-10/);
  });

  it("checks coverage first, never estimates, and claims a save only once committed", () => {
    const text = monthlyCheckInText("2026-10", false);
    expect(text).toContain("get_data_coverage");
    expect(text).toContain("Do not carry values forward");
    expect(text).toContain("saved only if status is committed");
  });
});

const ALL = () => [
  importSpreadsheetText("2026-11"),
  monthlyCheckInText("2026-10", false),
  monthlyCheckInText("2026-11", true),
  setUpFromSpreadsheetText("2026-11"),
  logWorkText(),
];

describe("set-up and work log prompt text (owner, 20 Dec 2026)", () => {
  it("never suggests reading emails, Slack or other messages", () => {
    for (const text of ALL()) {
      expect(text).not.toMatch(/e-?mail|slack|inbox|message|chat|teams|whatsapp/i);
    }
  });

  it("uses no em dashes", () => {
    for (const text of ALL()) {
      expect(text).not.toContain("\u2014");
    }
  });

  it("set-up only proposes: nothing is saved until the user saves it in Flump", () => {
    const text = setUpFromSpreadsheetText("2026-11");
    expect(text).toContain("Everything you send is a proposal.");
    expect(text).toContain("nothing is saved until I tick the rows and save them in Flump");
    expect(text).toContain("Never say my figures are saved because a staging call succeeded.");
  });

  it("set-up reads what is there first, stages in chunks, and covers every part of a setup", () => {
    const text = setUpFromSpreadsheetText("2026-11");
    for (const tool of [
      "get_data_coverage",
      "list_accounts",
      "list_budget_entries",
      "list_savings_goals",
      "get_debt_overview",
      "get_profile_and_plan",
      "list_tax_records",
      "list_work_log",
    ]) {
      expect(text, tool).toContain(tool);
    }
    for (const kind of [
      "stage_import",
      "budget_entry",
      "isEssential",
      "debt_payoff_goal",
      "savings_goal",
      "profile_finance",
      "pay_hours_entry",
      "tax_record",
      "work_log",
    ]) {
      expect(text, kind).toContain(kind);
    }
    expect(text).toContain("at most 1,000");
    expect(text).toMatch(/Drop months after 2026-11/);
  });

  it("outside the UK set-up asks for nothing Flump works out from UK rules, and keeps the rest", () => {
    const uk = setUpFromSpreadsheetText("2026-11").split("\n");
    const abroad = setUpFromSpreadsheetText("2026-11", false).split("\n");
    expect(abroad.join("\n")).not.toMatch(
      /Self Assessment|tax_record|list_tax_records|pay_hours_entry|Student Loan/,
    );
    expect(abroad).toContain("   - my financial details (profile_finance);");
    expect(abroad.join("\n")).toContain(
      "get_profile_and_plan, list_work_log and list_invoices. Skip",
    );
    expect(abroad.join("\n")).toContain("`Pension` or `Property`. An overdraft");
    // One line fewer (the records), and only the three that named UK parts are reworded.
    expect(abroad).toHaveLength(uk.length - 1);
    expect(abroad.filter((line) => !uk.includes(line))).toHaveLength(3);
  });

  it("outside the UK the import prompt offers no student loan type", () => {
    expect(importSpreadsheetText("2026-11", false)).not.toContain("Student Loan");
    expect(importSpreadsheetText("2026-11", false)).toContain("`Pension` or `Property`");
  });

  it("log-work asks for a missing date, hours or rate, checks for duplicates and drafts an invoice only when asked", () => {
    const text = logWorkText();
    expect(text).toContain("If a date, the hours or the rate is missing, ask me.");
    expect(text).toContain("never assume one");
    expect(text).toContain("Call list_work_log for those dates.");
    expect(text).toContain("Only if I ask for an invoice");
    expect(text).toContain("Its workLogEntryIds are the refs of the work_log adds it bills.");
    expect(text).toContain(
      "Send invoiceNumber only if I say the invoice already went out with that number.",
    );
  });

  it("this month's check-in finishes only with every balance, and offers a reminder with no figures", () => {
    const text = monthlyCheckInText("2026-11", true);
    expect(text).toContain("one check_in add with month 2026-11 last");
    expect(text).toContain("Never fill in a figure I have not given or confirmed.");
    expect(text).toContain("send the balances without the check_in");
    expect(text).toContain("put no figures in the reminder");
  });

  it("an earlier month takes balances only", () => {
    expect(monthlyCheckInText("2026-10", false)).not.toMatch(/check_in|remind/);
  });
});

describe("monthly-check-in month argument", () => {
  let h: TestHarness | undefined;
  afterEach(async () => {
    await h?.close();
    h = undefined;
  });
  const get = async (month: string) => {
    if (!h) {
      throw new Error("the harness is not connected");
    }
    const { messages } = await h.client.getPrompt({
      name: "monthly-check-in",
      arguments: { month },
    });
    return messages.map((m) => (m.content.type === "text" ? m.content.text : "")).join();
  };

  it("accepts the current month and October", async () => {
    h = await connectTestClient(emptyUser);
    const current = londonMonth();
    expect(await get(current)).toContain(`check-in for ${current}`);
    expect(await get("2025-10")).toContain("balances for 2025-10");
  });

  it("ignores a month with text in front of it", async () => {
    h = await connectTestClient(emptyUser);
    const text = await get("1 2025-06");
    expect(text).toContain(`check-in for ${londonMonth()}`);
    expect(text).not.toContain("1 2025-06");
  });
});
