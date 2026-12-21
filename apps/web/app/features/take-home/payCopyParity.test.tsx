// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DETAILS as PENSION_DETAILS, DETAILS_FORM } from "@flump/copy/pension";
import type { PayDayFigures as PayDayFiguresValue, PayFrequency } from "@flump/finance-engine";
import { payFrequencyOrMonthly } from "@flump/finance-engine";
import { DELTA_PANEL_COPY } from "@repo/ui";
import { describe, expect, it } from "vite-plus/test";
import { fillCurrencySlots } from "~/testUtils/currencySlots";
import { PAY_PART_LABELS } from "./components/TakeHomeBreakdown/TakeHomeBreakdown";
import {
  HOURS_KIND_OPTIONS,
  HOURS_LOG,
  hoursLogSummaryText,
  hoursOverProblem,
  hoursText,
  removeHoursLabel,
  removeHoursTitle,
} from "./hoursLogCopy";

/**
 * The mobile Pay tab says what web's Take-home pay page says (E12 S13, plan 9.10d). The app keeps
 * its words in `apps/mobile/src/copy/pay.ts`; this test, run by web's suite so a web-only change
 * fails at once, pins them to web's own constants and inline words. The mobile file sits outside
 * this project, so it is loaded by path (as `budgetCopyParity.test.tsx`). Where a web link opens a
 * page the app does not have, the app's words are web's with "on the website". The pay details
 * sheet takes each field's label and options from where web edits it. The words only the app
 * needs (the sheet's heading, its Save and the website line) follow web's style. The method hint
 * is the one changed sentence: it names salary sacrifice, as it sits above every answer.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
type Options = ReadonlyArray<{ value: string; label: string }>;
interface MobilePay {
  PAY: Words;
  HERO: Words;
  STRIP: Words;
  THIRD_CARD_LABELS: Words;
  DETAILS: Words;
  PAY_PART_LABELS: Words;
  ZONE: Words;
  PAY_CHANGE: Words;
  PAY_DETAILS: Words;
  EMPLOYMENT_TYPE_OPTIONS: Options;
  PAY_FREQUENCY_OPTIONS: Options;
  PAY_BASIS_OPTIONS: Options;
  payDayLine(figures: PayDayFiguresValue): string;
  PAY_DAY_AVERAGE_NOTE: string;
  salaryPerPayDay(amount: number, frequency: PayFrequency): string;
  hourlyPayHint(
    year: number,
    perPayDay: number,
    frequency: PayFrequency,
    fromLog?: boolean,
  ): string;
  TAX_REGION_OPTIONS: Options;
  STUDENT_LOAN_OPTIONS: Options;
  STUDENT_LOAN_NOT_SET: string;
  missingFactsPrompt(words: string): string;
  sharePercent(share: number): string;
  taxEstimateNote(taxYear: string): string;
  zoneSummarySaved(salary: number): string;
  zoneSummaryModified(change: number, monthly: number): string;
  zoneAnnouncement(monthly: number): string;
  formatPlans(plans: ReadonlyArray<string>): string;
  HOURS_LOG: Words;
  HOURS_KIND_OPTIONS: Options;
  hoursLogSummary(loggedHoursAWeek: number | null, usualHoursAWeek: number | null): string;
  hoursOverProblem(max: number): string;
  loggedHours(hours: number): string;
  removeHoursLabel(name: string): string;
  removeHoursTitle(name: string): string;
}

const load = async (): Promise<MobilePay> => {
  const copy: MobilePay = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/pay.ts", MOBILE_SRC))
  );
  return copy;
};

const source = (path: string) =>
  fillCurrencySlots(readFileSync(new URL(path, import.meta.url), "utf8"));
const container = source("../../containers/takeHome/TakeHomeContainer.tsx");
const calculator = source("./components/TakeHomeCalculator/TakeHomeCalculator.tsx");
const breakdown = source("./components/TakeHomeBreakdown/TakeHomeBreakdown.tsx");
const payChange = source("./components/PayChangeTool/PayChangeTool.tsx");
const estimateNote = source("../../components/tax/TaxEstimateNote/TaxEstimateNote.tsx");
const ageAndPay = source("../settings/components/AgeAndPaySection/AgeAndPaySection.tsx");
const profileTab = source("../settings/components/ProfileSections/ProfileSections.tsx");
// The option lists live in profileOptions, shared with the change review; the forms import them.
const profileOptions = source("../settings/profileOptions.ts");
const pensionDetails = source("../pension/components/PensionDetails/PensionDetails.tsx");
const accountRate = source("../../../../mobile/src/copy/accountForms.ts");

/** Each option of a web constant, as its source writes it. */
const expectOptions = (text: string, options: Options) => {
  for (const { value, label } of options) {
    expect(text).toContain(`{ value: "${value}", label: "${label}" }`);
  }
};

describe("the mobile pay details sheet asks how pay is set as web's Your age and pay does", () => {
  it("the same labels, options and pay day words", async () => {
    const m = await load();
    const p = m.PAY_DETAILS;
    for (const label of [p.payFrequency, p.hourlyRate, p.usualHours]) {
      expect(ageAndPay).toContain(`label="${label}"`);
    }
    expect(ageAndPay).toContain(`const PAY_BASIS_LABEL = "${p.payBasis}";`);
    expect(ageAndPay).toContain(`"${p.hourlyPrompt}"`);
    expectOptions(profileOptions, m.PAY_FREQUENCY_OPTIONS);
    expectOptions(profileOptions, m.PAY_BASIS_OPTIONS);
    // The phone's per-pay-day words, read through the one hint that says them.
    for (const { value: frequency } of m.PAY_FREQUENCY_OPTIONS) {
      const words = m
        .salaryPerPayDay(1, payFrequencyOrMonthly(frequency))
        .replace(/^£1 /, "")
        .replace(/ before tax$/, "");
      expect(profileOptions).toContain(
        `${frequency.includes("-") ? `"${frequency}"` : frequency}: "${words}"`,
      );
    }
    // Web's hints, written out in its template strings.
    expect(ageAndPay).toContain(
      "`${formatPounds(amountPerPayDay(salary, payFrequency))} ${perPayDay} before tax`",
    );
    expect(m.salaryPerPayDay(1000, "weekly")).toBe("£1,000 a week before tax");
    // Web's hint, with the same words around the figures.
    expect(ageAndPay).toContain(
      "a year before tax, with ${loggedHours === null ? HOURS_WORDS.usual : HOURS_WORDS.logged} every week of the year, paid holiday included.",
    );
    expect(ageAndPay).toContain(
      'const HOURS_WORDS = { usual: "these hours", logged: "the average hours you logged" } as const;',
    );
    expect(ageAndPay).toContain(
      "` That is ${formatPounds(amountPerPayDay(hourlyYear, payFrequency))} ${perPayDay}.`",
    );
    expect(m.hourlyPayHint(19_500, 750, "fortnightly")).toBe(
      "£19,500 a year before tax, with these hours every week of the year, paid holiday included. That is £750 every 2 weeks.",
    );
    expect(m.hourlyPayHint(19_500, 1625, "monthly")).toBe(
      "£19,500 a year before tax, with these hours every week of the year, paid holiday included.",
    );
    expect(m.hourlyPayHint(19_500, 1625, "monthly", true)).toBe(
      "£19,500 a year before tax, with the average hours you logged every week of the year, paid holiday included.",
    );
  });

  it("the pay day line in the take-home details", async () => {
    const m = await load();
    const payDay = source("./components/PayDayFigures/PayDayFigures.tsx");
    expect(payDay).toContain(
      "`Each pay day: about ${formatCurrency(figures.takeHome)} take-home ${per}.`",
    );
    expect(payDay).toContain("const per = PER_PAY_DAY[figures.frequency];");
    expect(payDay).toContain(`"${m.PAY_DAY_AVERAGE_NOTE}"`);
    const figures: PayDayFiguresValue = { frequency: "fortnightly", payDays: 26, takeHome: 850 };
    expect(m.payDayLine(figures)).toBe("Each pay day: about £850 take-home every 2 weeks.");
  });
});

describe("the mobile Pay tab says what web's Take-home pay page says", () => {
  it("the page header", async () => {
    const { PAY } = await load();
    expect(container).toContain(`description="${PAY.description}"`);
    expect(container).toContain(`title="${PAY.title}"`);
  });

  it("the hero, its estimate label and its prompts", async () => {
    const m = await load();
    const h = m.HERO;
    expect(calculator).toContain(`const heroLabel = "${h.label}";`);
    // Web's hero tag reads "Estimated" since 20 December 2026 (owner, T2); the phone still shows
    // "Unverified estimate" until its own change (see "web changes the phone has not had yet").
    expect(calculator).toContain("estimateLabel={DELTA_PANEL_COPY.takeHomeEstimateBadge}");
    expect(calculator).toContain(`subline={loanLeftOutNotice ?? "${h.workedOut}"}`);
    expect(calculator).toContain(`subline="${h.typed}"`);
    expect(calculator).toContain(`emptyPrompt="${h.noSalary}"`);
    expect(calculator).toContain(`profileLink("${h.addSalary}", SALARY_HREF)`);
    expect(calculator).toContain(`profileLink("${h.addDetails}")`);
    expect(calculator).toContain(`(state.notice ?? "${h.refusedFallback}")`);
    expect(calculator).toContain(
      "`Add your ${state.missingWords} to see an estimate of your take-home pay.`",
    );
    expect(m.missingFactsPrompt("employment type and pension method")).toBe(
      "Add your employment type and pension method to see an estimate of your take-home pay.",
    );
  });

  it("the strip, its labels and the typed take-home's one prompt", async () => {
    const m = await load();
    const s = m.STRIP;
    expect(calculator).toContain(`label="${s.salary}"`);
    expect(calculator).toContain(`subtext="${s.salaryCaption}"`);
    expect(calculator).toContain(`label="${s.payBeforeTax}"`);
    expect(calculator).toContain(`label="${s.taxAndNi}"`);
    expect(calculator).toContain(`label="${s.incomeTax}"`);
    expect(calculator).toContain(`label="${s.nationalInsurance}"`);
    expect(calculator).toContain(`label="${s.pension}"`);
    expect(calculator).toContain(`notSetLabel="${s.none}"`);
    expect(calculator).toContain(`title: "${s.typedPromptTitle}"`);
    expect(calculator).toContain(`description: "${s.typedPromptDescription}"`);
    for (const [key, label] of Object.entries(m.THIRD_CARD_LABELS)) {
      expect(calculator).toContain(`${key}: "${label}"`);
    }
  });

  it("Show details: the table", async () => {
    const m = await load();
    const d = m.DETAILS;
    expect(breakdown).toContain(`title="${d.show}"`);
    expect(breakdown).toContain(`caption="${d.tableCaption}"`);
    expect(m.PAY_PART_LABELS).toEqual(PAY_PART_LABELS);
  });

  it("the what-if zone, its notice, summaries and announcement", async () => {
    const m = await load();
    const z = m.ZONE;
    expect(calculator).toContain(`title="${z.title}"`);
    expect(calculator).toContain(`showLabel="${z.show}"`);
    expect(z.unverifiedBanner).toBe(DELTA_PANEL_COPY.unverifiedBanner);
    expect(calculator).toContain("<ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} />");
    expect(calculator).toContain(
      "`Starting from your saved salary of ${formatCurrency(salary)} a year and your take-home pay above.`",
    );
    expect(m.zoneSummarySaved(32_000)).toBe(
      "Starting from your saved salary of £32,000 a year and your take-home pay above.",
    );
    expect(calculator).toContain(
      "`Your illustration: a ${formatCurrency(change)} pay rise adds an estimated ${formatCurrency(monthly)} a month to your take-home pay.`",
    );
    expect(m.zoneSummaryModified(10_000, 566)).toBe(
      "Your illustration: a £10,000 pay rise adds an estimated £566 a month to your take-home pay.",
    );
    expect(calculator).toContain(
      "`Your illustration: ${formatCurrency(-change)} less pay a year takes an estimated ${formatCurrency(-monthly)} a month off your take-home pay.`",
    );
    expect(m.zoneSummaryModified(-5000, -284)).toBe(
      "Your illustration: £5,000 less pay a year takes an estimated £284 a month off your take-home pay.",
    );
    expect(calculator).toContain(
      "`estimated change in take-home pay: ${formatCurrency(monthly)} a month more`",
    );
    expect(calculator).toContain(
      "`estimated change in take-home pay: ${formatCurrency(-monthly)} a month less`",
    );
    expect(m.zoneAnnouncement(283)).toBe("estimated change in take-home pay: £283 a month more");
    expect(m.zoneAnnouncement(-284)).toBe("estimated change in take-home pay: £284 a month less");
    expect(calculator).toContain(`"${m.zoneAnnouncement(0)}"`);
    expect(m.zoneAnnouncement(0)).toBe("estimated change in take-home pay: £0 a month");
  });

  it("Change your pay", async () => {
    const { PAY_CHANGE } = await load();
    expect(payChange).toContain(`label="${PAY_CHANGE.result}"`);
    expect(payChange).toContain(`<span className={outcomeUnit()}>${PAY_CHANGE.unit}</span>`);
    // The shared Heading primitive (h3, sm, text.primary), not a faint label.md paragraph.
    expect(payChange.replaceAll(/\s+/g, " ")).toContain(
      `<Heading as="h3" className={partsHeading()} id="pay-change-parts" size="sm"> Changes </Heading>`,
    );
    expect(payChange).toContain(`label: "${PAY_CHANGE.payBeforeTax}"`);
  });

  /**
   * The owner's 20 December 2026 Take-home feedback (T2, T3, T5, T7, T8, T9) changed web only; the
   * phone's Pay tab is a separate change. Each line pins what the phone still says and that web no
   * longer says it, so the gap is listed here and closes the moment either side moves.
   */
  it("web changes the phone has not had yet", async () => {
    const m = await load();
    const d = m.DETAILS;
    const differs = (mobileWords: string, webWords: string) => {
      expect(calculator + payChange).not.toContain(mobileWords);
      expect(calculator + payChange).toContain(webWords);
    };
    // T2: the hero tag.
    expect(m.HERO.estimateLabel).toBe(DELTA_PANEL_COPY.unverifiedBadge);
    expect(DELTA_PANEL_COPY.takeHomeEstimateBadge).toBe("Estimated");
    // T3: the pay before tax card's caption left web.
    expect(calculator).not.toContain(m.STRIP.payBeforeTaxCaption);
    // T5: the share not taken home, pay after pension and the estimate note left web's details.
    for (const words of [
      d.shareNotTakenHome,
      d.shareNotTakenHomeHint,
      d.payAfterPension,
      d.payAfterPensionHint,
    ]) {
      expect(calculator).not.toContain(words);
    }
    expect(calculator).not.toContain("TaxEstimateNote");
    expect(estimateNote).toContain("Estimate for {taxYear}, based on the figures you entered");
    expect(m.taxEstimateNote("2026/27")).toBe(
      "Estimate for 2026/27, based on the figures you entered",
    );
    // T7: the zone's intro names both directions; the minus hint left and the label says it.
    differs(m.ZONE.intro, "See how your take-home pay would change with an increase or decrease.");
    differs(`helperText="${m.PAY_CHANGE.hint}"`, "Increase or decrease in pay a year, before tax");
    expect(payChange).not.toContain(`label="${m.PAY_CHANGE.label}"`);
    // T8: the parts heading.
    expect(payChange).not.toContain(m.PAY_CHANGE.partsHeading);
    // T9: the link to the pay rise calculator left web.
    expect(calculator).not.toContain(m.ZONE.calculator);
  });

  it("the pay details sheet: each field's label and options from where web edits it", async () => {
    const m = await load();
    const p = m.PAY_DETAILS;
    expect(ageAndPay).toContain(`label="${p.salary}"`);
    expect(ageAndPay).toContain(`label="${p.employmentType}"`);
    expect(ageAndPay).toMatch(
      /import \{\s+EMPLOYMENT_TYPE_OPTIONS,[^}]*\} from "..\/..\/profileOptions";/,
    );
    expect(ageAndPay).toContain("options={EMPLOYMENT_TYPE_OPTIONS}");
    expectOptions(profileOptions, m.EMPLOYMENT_TYPE_OPTIONS);
    expect(ageAndPay).toContain("label={`Your pension contribution (${unitLabel})`}");
    expect(ageAndPay).toContain('"% of salary"');
    expect(p.pension).toBe("Your pension contribution (% of salary)");
    expect(profileTab).toContain(`label="${p.taxRegion}"`);
    expect(profileTab).toContain(
      'import { STUDENT_LOAN_OPTIONS, TAX_REGION_OPTIONS } from "../../profileOptions";',
    );
    expect(profileTab).toContain("options={TAX_REGION_OPTIONS}");
    expectOptions(profileOptions, m.TAX_REGION_OPTIONS);
    expect(profileTab).toContain(`label="${p.studentLoan}"`);
    expect(profileTab).toContain(`>${m.STUDENT_LOAN_NOT_SET}</option>`);
    expect(profileTab).toContain("{STUDENT_LOAN_OPTIONS.map((option) => (");
    expectOptions(profileOptions, m.STUDENT_LOAN_OPTIONS);
    expect(m.formatPlans(["PLAN_1", "POSTGRAD"])).toBe("Plan 1 and Postgraduate loan");
    expect(p.method).toBe(PENSION_DETAILS.method);
    expect(p.methodSacrifice).toBe(PENSION_DETAILS.methodSacrifice);
    expect(p.methodNoSacrifice).toBe(PENSION_DETAILS.methodNone);
    // Mobile only: web's hint sits on its salary sacrifice checkbox; the app's sits under the
    // "Method" group above every answer, so it names salary sacrifice.
    expect(DETAILS_FORM.sacrificeHint).toBe(
      "Taken from your pay before Income Tax and National Insurance.",
    );
    expect(p.methodHint).toBe(
      "Salary sacrifice is taken from your pay before Income Tax and National Insurance.",
    );
    expect(pensionDetails).toContain(`NOT_SET`);
    expect(p.notSet).toBe("Not set");
    expect(DETAILS_FORM.save).toContain(p.save);
    expect(p.cancel).toBe(DETAILS_FORM.cancel);
    // The rate's check is the account forms' own words, already pinned to web.
    expect(accountRate).toContain(`rate: "${p.pensionProblem}"`);
  });
});

describe("hours log copy parity", () => {
  it("the phone's hours log uses web's words", async () => {
    const m = await load();
    expect(m.HOURS_LOG).toEqual(HOURS_LOG);
    expect(m.HOURS_KIND_OPTIONS).toEqual(HOURS_KIND_OPTIONS);
    for (const [logged, usual] of [
      [30.25, 20],
      [null, 1],
      [null, 37.5],
      [null, null],
    ] as const) {
      expect(m.hoursLogSummary(logged, usual)).toBe(hoursLogSummaryText(logged, usual));
    }
    for (const hours of [0, 1, 7.5, 40.25]) {
      expect(m.loggedHours(hours)).toBe(hoursText(hours));
    }
    expect(m.hoursOverProblem(720)).toBe(hoursOverProblem(720));
    expect(m.removeHoursLabel("November 2026")).toBe(removeHoursLabel("November 2026"));
    expect(m.removeHoursTitle("November 2026")).toBe(removeHoursTitle("November 2026"));
  });
});
