// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { accountFieldSet } from "@flump/finance-engine";
import { asAtTaxYear, DELTA_PANEL_COPY, DELTA_TABLE_ROWS } from "@repo/ui";
import { describe, expect, it } from "vite-plus/test";
import { REGION_ASSUMPTION_LABEL } from "~/utils/taxTrapCopy";
import {
  PENSION_ZONE_INTRO,
  PENSION_ZONE_SHOW_LABEL,
  PENSION_ZONE_TITLE,
} from "./components/PensionContributionScenario/PensionContributionScenario";
import { PENSION_TAKE_HOME_COPY } from "./components/PensionTakeHomeEffect/PensionTakeHomeEffect";
import { NOT_SET } from "./contribution";

/**
 * The mobile Pension screen says what web's Pension page says (E12 S12, plan 9.10e). The app keeps
 * its words in `apps/mobile/src/copy/pension.ts`; this test, run by web's suite so a web-only change
 * fails at once, pins them to web's own constants and inline words. The mobile file sits outside
 * this project, so it is loaded by path (as `budgetCopyParity.test.tsx`). Where a web link opens a
 * page the app does not have, the app's words are web's with "on the website". The one mobile-only
 * sentence is the what-if's prompt, since the app has a typed percentage in place of web's slider.
 * Every sentence with a threshold in it is the engine's on both, so none is pinned here.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobilePension {
  NOT_SET: string;
  PENSION: Words;
  SUMMARY: Words;
  RETIREMENT: Words;
  DETAILS: Words;
  DETAILS_FORM: Words;
  RULES: Words;
  ZONE: Words;
  TAKE_HOME: Words;
  CHANGE_ROWS: Words;
  TRAP: Words;
  inPots(count: number): string;
  editPot(name: string): string;
  salaryYearly(salary: number): string;
  asAtTaxYear(year: string): string;
  reliefSentence(relief: number): string;
  signedMonthly(value: number): string;
}

async function load(): Promise<MobilePension> {
  const words: MobilePension = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/pension.ts", MOBILE_SRC))
  );
  return words;
}

async function loadForms(): Promise<{ ACCOUNT_FORM: Words }> {
  const words: { ACCOUNT_FORM: Words } = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/accountForms.ts", MOBILE_SRC))
  );
  return words;
}

/** A web source file with its whitespace collapsed, so a string split over lines still matches. */
const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replaceAll(/\s+/g, " ");
const container = source("../../containers/pension/PensionContainer.tsx");
const summary = source("./components/PensionSummary/PensionSummary.tsx");
const list = source("./components/PensionAccountsList/PensionAccountsList.tsx");
const details = source("./components/PensionDetails/PensionDetails.tsx");
const rules = source("./components/PensionRules/PensionRules.tsx");
const scenario = source("./components/PensionContributionScenario/PensionContributionScenario.tsx");
const dialog = source("./components/AddPensionAccountDialog/AddPensionAccountDialog.tsx");

describe("the mobile Pension screen says what web's Pension page says", () => {
  it("the page header, the add button and the empty state", async () => {
    const { PENSION, NOT_SET: notSet } = await load();
    expect(notSet).toBe(NOT_SET);
    expect(container).toContain(`title="${PENSION.title}"`);
    expect(container).toContain(`subtitle="${PENSION.description}"`);
    expect(container).toContain(`${PENSION.addPot} </Button>`);
    expect(container).toContain(`title="${PENSION.emptyTitle}"`);
    expect(container).toContain(`description="${PENSION.emptyDescription}"`);
  });

  it("the hero, the one cell and its two prompts", async () => {
    const m = await load();
    const s = m.SUMMARY;
    expect(summary).toContain(`label="${s.total}"`);
    expect(summary).toContain(`emptyPrompt="${s.heroEmptyPrompt}"`);
    expect(summary).toContain(
      'subline={`In ${potsCount} ${potsCount === 1 ? "pension pot" : "pension pots"}`}',
    );
    expect(m.inPots(1)).toBe("In 1 pension pot");
    expect(m.inPots(2)).toBe("In 2 pension pots");
    expect(summary).toContain(`label="${s.goingIn}"`);
    expect(summary).toContain(`? "${s.captionWithPots}"`);
    expect(summary).toContain(`: "${s.caption}"`);
    expect(summary).toContain(`title: "${s.ratesPrompt}"`);
    expect(summary).toContain(`title: "${s.salaryPrompt}"`);
    expect(summary).toContain(`promptTo("${s.addRates}"`);
    expect(summary).toContain(`promptTo("${s.updateDetails}"`);
  });

  it("the retirement line, its link opening the app's own Retirement plan page (S21)", async () => {
    const { RETIREMENT } = await load();
    expect(container).toContain(`${RETIREMENT.sentence}{" "}`);
    expect(container).toContain(`${RETIREMENT.link} </Link>`);
  });

  it("Your details: the heading, the pots and the salary and contributions", async () => {
    const m = await load();
    const d = m.DETAILS;
    expect(details).toContain(`title="${d.title}"`);
    expect(details).toContain(`description="${d.description}"`);
    expect(list).toContain(`>${d.pots}</h2>`);
    expect(list).toContain(`? "${d.pastPot}" : "${d.currentPot}"`);
    expect(list).toContain(`title="${d.showAllPots}"`);
    expect(list).toContain("aria-label={`Edit ${acc.name}`}");
    expect(m.editPot("Old pot")).toBe("Edit Old pot");
    expect(details).toContain(`title="${d.facts}"`);
    for (const key of ["salary", "youPay", "employerPays", "method"] as const) {
      expect(details).toContain(`<dt>${d[key]}</dt>`);
    }
    expect(details).toContain("`${formatCurrency(annualSalary)} a year`");
    expect(m.salaryYearly(58_000)).toBe("£58,000 a year");
    expect(details).toContain(`RATES_NOT_SET_NOTE = "${d.ratesNotSetNote}"`);
    expect(details).toContain(`aria-label="${d.editFacts}"`);
    expect(details).toContain(`/> ${d.edit} </Button>`);
    expect(details).toContain(`? "${d.methodSacrificeNi}"`);
    expect(details).toContain(`: "${d.methodSacrifice}"`);
    expect(details).toContain(`: "${d.methodNone}"`);
  });

  it("the details form's labels, hints and buttons", async () => {
    const { DETAILS_FORM: f } = await load();
    expect(details).toContain(`aria-label="${f.title}"`);
    for (const key of ["salary", "employee", "employer"] as const) {
      expect(details).toContain(`label="${f[key]}"`);
    }
    expect(details).toContain(`hint="${f.sacrificeHint}"`);
    expect(details).toContain(`label="${f.sacrifice}"`);
    expect(details).toContain(`label="${f.employerNi}"`);
    expect(details).toContain(`? "${f.employerNiHint}"`);
    expect(details).toContain(`: "${f.employerNiOff}"`);
    expect(details).toContain(`/> ${f.cancel} </Button>`);
    expect(details).toContain(`: "${f.save}"`);
  });

  it("UK pension rules: the drawer's title (its lines are the engine's)", async () => {
    const { RULES } = await load();
    expect(rules).toContain(`title="${RULES.title}"`);
  });

  it("the what-if: its title, show label, input and the no-salary sentence", async () => {
    const { ZONE } = await load();
    expect(ZONE.title).toBe(PENSION_ZONE_TITLE);
    expect(ZONE.show).toBe(PENSION_ZONE_SHOW_LABEL);
    expect(ZONE.intro).toBe(PENSION_ZONE_INTRO);
    expect(scenario).toContain(`label="${ZONE.input}"`);
    expect(ZONE.noSalary).toBe(
      "Add your salary in Profile to see the effect of a change on your take-home pay.",
    );
    expect(scenario).toContain(
      'Add your salary in{" "} <Link className={noSalaryLink()} to="/app/profile#settings-age-and-pay"> Profile </Link>{" "} to see the effect of a change on your take-home pay.',
    );
    // What is typed is a "ballpark figure" (copy guide), never "rough"; what Flump works out is
    // an estimate, never ballpark.
    expect(ZONE.inputHint).toBe("Type a percentage of your salary. A ballpark figure is fine.");
  });

  it("the take-home effect: web's words, the shared row names and the badge", async () => {
    const m = await load();
    const t = m.TAKE_HOME;
    for (const key of [
      "outcomeLabel",
      "perMonth",
      "reachesPension",
      "reliefLabel",
      "tableTitle",
      "changeColumn",
      "noChangeValue",
      "noChange",
      "methodSalarySacrifice",
      "methodNetPay",
      "methodAssumed",
    ] as const) {
      expect(t[key]).toBe(PENSION_TAKE_HOME_COPY[key]);
    }
    expect(t.missing).toBe(
      `${PENSION_TAKE_HOME_COPY.missing} ${PENSION_TAKE_HOME_COPY.missingLink} ${PENSION_TAKE_HOME_COPY.missingTail}`,
    );
    expect(t.unverifiedLead).toBe(DELTA_PANEL_COPY.unverifiedBanner);
    for (const row of DELTA_TABLE_ROWS.filter((r) => r.key !== "pension")) {
      expect(m.CHANGE_ROWS[row.key]).toBe(row.label);
    }
    expect(m.asAtTaxYear("2026/27")).toBe(asAtTaxYear("2026/27"));
    expect(m.reliefSentence(39)).toBe("Covered by tax and National Insurance relief: £39 a month.");
    expect(m.signedMonthly(-58)).toBe("-£58 a month");
    expect(m.signedMonthly(97)).toBe("+£97 a month");
  });

  it("the £100,000 line's button and the region assumption (its sentences are the engine's)", async () => {
    const { TRAP } = await load();
    expect(container).toContain(`${TRAP.model} </Button>`);
    expect(container).toContain(`term="${TRAP.regionTerm}"`);
    expect(TRAP.regionAssumption).toBe(REGION_ASSUMPTION_LABEL);
    expect(container).toContain(`${TRAP.setRegion} </Link>`);
    expect(TRAP.setRegionOnWebsite).toBe(`${TRAP.setRegion} on the website`);
  });

  it("the account form's Pot status is web's Pension dialog's (ruling 2)", async () => {
    const { ACCOUNT_FORM } = await loadForms();
    const status = accountFieldSet({ type: "Pension" }).potStatus;
    expect(dialog).toContain(`legend="${status?.legend}"`);
    expect(dialog).toContain("options={POT_STATUS_OPTIONS}");
    expect(dialog).toContain(`: "${ACCOUNT_FORM.pastPotMonthly}"`);
  });
});
