import {
  CHILDCARE,
  CHILDCARE_FUNDED_LINKS,
  CHILDCARE_NI_SUBSIDY_LINK,
  CHILDCARE_TAX_FREE_LINK,
} from "@flump/copy/childcare";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ChildcareCostCalculator } from "./ChildcareCostCalculator";

const NOW = new Date("2026-12-22T12:00:00Z");
const show = (props: Parameters<typeof ChildcareCostCalculator>[0] = {}) =>
  render(<ChildcareCostCalculator now={NOW} persistSeed={false} {...props} />);

const outcomes = () => within(screen.getByTestId("childcare-outcomes"));
const slider = (label: string) => screen.getByRole<HTMLInputElement>("slider", { name: label });
const nation = () => screen.getByRole<HTMLSelectElement>("combobox", { name: CHILDCARE.nation });
const pick = (value: string) => fireEvent.change(nation(), { target: { value } });
const toggle = (label: string) => fireEvent.click(screen.getByRole("switch", { name: label }));
const open = (title: string) => fireEvent.click(screen.getByRole("button", { name: title }));
const rows = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent);

afterEach(() => {
  localStorage.clear();
});

describe("ChildcareCostCalculator", () => {
  it("starts from the worked example: £401 a month, £4,816 a year, on 2026/27 rules", () => {
    show();
    expect(outcomes().getByText("£401")).toBeDefined();
    expect(outcomes().getByText("£4,816")).toBeDefined();
    expect(outcomes().getByText(CHILDCARE.monthCaption)).toBeDefined();
    expect(screen.getByText("Support rules for 2026/27")).toBeDefined();
    expect(screen.queryByTestId("childcare-rules-out-of-date")).toBeNull();
  });

  it("recalculates from the hours, weeks, rate and funded hours typed", () => {
    show();
    fireEvent.change(slider(CHILDCARE.hoursPerWeek), { target: { value: "30" } });
    fireEvent.change(slider(CHILDCARE.weeksPerYear), { target: { value: "48" } });
    fireEvent.change(slider(CHILDCARE.hourlyRate), { target: { value: "6" } });
    fireEvent.change(slider(CHILDCARE.fundedHours), { target: { value: "570" } });
    // 1,440 - 570 = 870 hours x £6 = £5,220. Less 20% (£1,044) = £4,176, £348 a month.
    expect(outcomes().getByText("£348")).toBeDefined();
    expect(outcomes().getByText("£4,176")).toBeDefined();
  });

  it("lists each step, with a support's limit under it", () => {
    show({ initialValues: { weeksPerYear: 52, hourlyRate: 10, fundedHoursPerYear: 0 } });
    open(CHILDCARE.workingTitle);
    expect(rows()).toEqual([
      "Full cost£20,800",
      "Less funded hours£0",
      "Less Tax-Free ChildcareTax-Free Childcare is at its limit of £500 every 3 months.£2,000",
      "Estimated cost£18,800",
    ]);
    toggle(CHILDCARE.higherLimit);
    expect(rows()[2]).toBe(
      "Less Tax-Free ChildcareTax-Free Childcare is at its limit of £1,000 every 3 months.£4,000",
    );
  });

  it("leaves Tax-Free Childcare and its higher limit out when switched off", () => {
    show();
    open(CHILDCARE.workingTitle);
    toggle(CHILDCARE.taxFree);
    expect(outcomes().getByText("£6,020")).toBeDefined();
    expect(rows()).toEqual(["Full cost£14,000", "Less funded hours£7,980", "Estimated cost£6,020"]);
    expect(screen.queryByRole("switch", { name: CHILDCARE.higherLimit })).toBeNull();
  });

  it("another nation brings its own funded hours, hint and official page", () => {
    show();
    pick("wales");
    expect(slider(CHILDCARE.fundedHours).value).toBe("1440");
    expect(
      screen.getByText(
        "Up to 1,440 for working parents of children aged 3 and 4. This includes nursery education.",
      ),
    ).toBeDefined();
    open(CHILDCARE.conditionsTitle);
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual([CHILDCARE_FUNDED_LINKS.wales.url, CHILDCARE_TAX_FREE_LINK.url]);
  });

  it("offers the Northern Ireland subsidy there only, and only with Tax-Free Childcare", () => {
    show();
    expect(screen.queryByRole("switch", { name: CHILDCARE.niSubsidy })).toBeNull();
    pick("northernIreland");
    fireEvent.change(slider(CHILDCARE.fundedHours), { target: { value: "475" } });
    open(CHILDCARE.workingTitle);
    // Signed vector (c): pence in one row puts pence in every row.
    expect(rows()).toEqual([
      "Full cost£14,000.00",
      "Less funded hours£3,325.00",
      "Less Northern Ireland subsidy£1,601.25",
      "Less Tax-Free Childcare£1,814.75",
      "Estimated cost£7,259.00",
    ]);
    open(CHILDCARE.conditionsTitle);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toContain(
      CHILDCARE_NI_SUBSIDY_LINK.url,
    );
    toggle(CHILDCARE.niSubsidy);
    expect(rows()).toHaveLength(4);
    toggle(CHILDCARE.taxFree);
    expect(screen.queryByRole("switch", { name: CHILDCARE.niSubsidy })).toBeNull();
  });

  it("says when funded hours cover everything, and when nothing is entered", () => {
    show({ initialValues: { hoursPerWeek: 20, weeksPerYear: 38 } });
    expect(outcomes().getByText(CHILDCARE.fullyFunded)).toBeDefined();
    fireEvent.change(slider(CHILDCARE.hoursPerWeek), { target: { value: "0" } });
    expect(outcomes().getByText(CHILDCARE.nothingEntered)).toBeDefined();
    // Words on both cards, never a £0 that reads as an estimate.
    expect(outcomes().getAllByText(CHILDCARE.noEstimate)).toHaveLength(2);
    expect(outcomes().queryByText("£0")).toBeNull();
  });

  it("says its rules may be out of date once the tax year has moved on", () => {
    show({ now: new Date("2027-04-06T12:00:00Z") });
    expect(screen.getByTestId("childcare-rules-out-of-date").textContent).toBe(
      "This uses the 2026/27 rules. The 2027/28 rules are not in Flump yet, so the estimate may be out of date.",
    );
  });

  it("keeps the working and conditions closed, and shows one notice", () => {
    show();
    for (const name of [CHILDCARE.workingTitle, CHILDCARE.conditionsTitle]) {
      expect(screen.getByRole("button", { name }).getAttribute("aria-expanded")).toBe("false");
    }
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
    expect(screen.getByTestId("projection-notice").textContent).toMatch(
      /^Unverified estimate\. Guidance, not advice\./,
    );
  });

  it("keeps funded hours the person set when the nation changes", () => {
    show();
    fireEvent.change(slider(CHILDCARE.fundedHours), { target: { value: "0" } });
    fireEvent.change(screen.getByRole("combobox", { name: CHILDCARE.nation }), {
      target: { value: "wales" },
    });
    expect(slider(CHILDCARE.fundedHours).value).toBe("0");
  });

  it("says beside the figures, not behind a control, that it does not check who can get support", () => {
    show({ initialValues: { includeTaxFree: false, fundedHoursPerYear: 0 } });
    const line = screen.getByText(
      "The starting figures are an example. Flump does not check whether a family can get this support.",
    );
    expect(line.previousElementSibling).toBe(screen.getByTestId("childcare-outcomes"));
  });

  it("hides its own title when embedded, and its sections move up a heading level", () => {
    const { unmount } = show();
    expect(screen.getByRole("heading", { level: 2, name: CHILDCARE.title })).toBeDefined();
    open(CHILDCARE.conditionsTitle);
    expect(screen.getByRole("heading", { level: 3, name: CHILDCARE.fundedHeading })).toBeDefined();
    unmount();
    show({ embedded: true });
    expect(screen.queryByText(CHILDCARE.title)).toBeNull();
    open(CHILDCARE.conditionsTitle);
    expect(screen.getByRole("heading", { level: 2, name: CHILDCARE.fundedHeading })).toBeDefined();
  });

  it("hands on no childcare figure or choice, and stores nothing when told not to", () => {
    const onSave = vi.fn();
    show({ onSaveAndContinue: onSave });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign up" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      inferredModules: ["budget"],
      timestamp: expect.any(Number),
    });
    expect(localStorage).toHaveLength(0);
  });
});
