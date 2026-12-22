import { selectPayPage } from "@flump/finance-engine";
import type { StoredProfile } from "@flump/finance-engine";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import { withRootLoader } from "~/test/rootLoaderRouter";
import customRender from "~/testUtils/customRender";
import { ParentalLeavePlanner } from "./ParentalLeavePlanner";

vi.mock("react-router", async () => await vi.importActual("react-router"));

/** £32,000 in England with no pension: the engine test's worked example, 39 weeks from January. */
const page = (overrides: StoredProfile = {}) =>
  selectPayPage({
    profile: {
      employmentType: "employed",
      pensionPercent: 0,
      isSalarySacrifice: false,
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      ...overrides,
    },
    annualSalary: 32_000,
    taxYear: "2026/27",
  });

function open(overrides: StoredProfile = {}, goalsOpen = true) {
  customRender(
    <ParentalLeavePlanner goalsOpen={goalsOpen} page={page(overrides)} today="2026-12-22" />,
    { wrapper: withRootLoader({}) },
  );
  fireEvent.click(screen.getByRole("button", { name: "Show estimate: parental leave pay" }));
}

const outcome = () => screen.getByTestId("parental-leave-outcome");
const months = () => within(screen.getByRole("list", { name: "Month by month" }));

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("<ParentalLeavePlanner />", () => {
  test("is closed at first, with nothing worked out on screen", () => {
    customRender(<ParentalLeavePlanner goalsOpen page={page()} today="2026-12-22" />, {
      wrapper: withRootLoader({}),
    });
    expect(screen.getByRole("heading", { name: "Parental leave pay" })).toBeDefined();
    expect(screen.queryByTestId("parental-leave-outcome")).toBeNull();
    expect(
      screen.getByText("Starting from your saved salary and take-home pay above."),
    ).toBeDefined();
  });

  test("shows the worked example: 39 weeks of maternity leave from next month", () => {
    open();
    expect(outcome().textContent).toContain("Less than usual during leave");
    expect(outcome().textContent).toContain("£10,446");
    expect(outcome().textContent).toContain(
      "Estimated take-home pay is £9,471 over 9 months. Usually it is £19,917.",
    );
    // Leave starts next month, so there is no whole month left to spread it over.
    expect(outcome().textContent).not.toContain("before leave");
    expect(months().getByText("January 2027")).toBeDefined();
    expect(months().getByText("£2,059")).toBeDefined();
    expect(
      months().getByText("£1,315 less than usual, includes £37 of tax paid back"),
    ).toBeDefined();
    expect(
      screen.getByText(
        "From April 2027 this uses the proposed rate of £201.11 a week, which is not yet law.",
      ),
    ).toBeDefined();
    expect(
      screen
        .getByRole("link", { name: /Maternity leave on GOV.UK: who can get it/ })
        .getAttribute("href"),
    ).toBe("https://www.gov.uk/maternity-pay-leave/pay");
  });

  test("a later start spreads the shortfall over the months left, and reset puts it back", () => {
    open();
    fireEvent.change(screen.getByLabelText("Month leave starts"), { target: { value: "2027-03" } });
    expect(outcome().textContent).toContain("Spread over the 2 months before leave");
    expect(outcome().textContent).toMatch(/£[\d,]+ a month/);
    fireEvent.click(screen.getByRole("button", { name: /Reset/ }));
    expect(outcome().textContent).toContain("£10,446");
    expect(screen.queryByRole("button", { name: /Reset/ })).toBeNull();
  });

  test("52 weeks counts the months with no pay", () => {
    open();
    fireEvent.change(screen.getByLabelText("Weeks off"), { target: { value: "52" } });
    // Paid to 30 September: October and November are whole unpaid months, and so is December up to
    // day 364, the 30th, which leaves one working day.
    expect(outcome().textContent).toContain("Months with no pay2");
  });

  test("a new kind of leave starts at its paid weeks and links its own page", () => {
    open();
    fireEvent.change(screen.getByLabelText("Type of leave"), { target: { value: "paternity" } });
    expect(screen.getByLabelText<HTMLInputElement>("Weeks off").value).toBe("2");
    expect(screen.getByText("Up to 2 weeks, all paid.")).toBeDefined();
    expect(screen.getByRole("link", { name: /Paternity leave on GOV.UK/ })).toBeDefined();
  });

  test("blank weeks ask for them instead of showing £0", () => {
    open();
    fireEvent.change(screen.getByLabelText("Weeks off"), { target: { value: "" } });
    expect(outcome().textContent).toContain("Enter the weeks off to see an estimate.");
    expect(outcome().textContent).not.toContain("£");
    expect(screen.queryByRole("list", { name: "Month by month" })).toBeNull();
  });

  test("full pay for every week leaves no shortfall and no savings link", () => {
    open();
    expect(screen.queryByLabelText("First weeks at a higher rate")).toBeNull();
    fireEvent.change(screen.getByLabelText("Weeks off"), { target: { value: "4" } });
    fireEvent.click(screen.getByLabelText("My employer pays more than the statutory amount"));
    fireEvent.change(screen.getByLabelText("First weeks at a higher rate"), {
      target: { value: "4" },
    });
    fireEvent.change(screen.getByLabelText("Share of usual pay for those weeks"), {
      target: { value: "100" },
    });
    expect(outcome().textContent).toContain("The same as usual during leave");
    expect(outcome().textContent).toContain("£0");
    expect(screen.queryByRole("link", { name: "Go to Savings goals" })).toBeNull();
  });

  test("the second run follows the first, and statutory pay can go on top", () => {
    open();
    fireEvent.change(screen.getByLabelText("Weeks off"), { target: { value: "4" } });
    fireEvent.click(screen.getByLabelText("My employer pays more than the statutory amount"));
    type("First weeks at a higher rate", "2");
    type("Share of usual pay for those weeks", "100");
    type("Weeks after that", "2");
    type("Share of usual pay after that", "50");
    // 14 days at usual pay, then 90% of earnings, which is more than half pay.
    const without = outcome().textContent;
    expect(without).not.toContain("The same as usual");
    // Half pay with 90% on top is held at usual pay, so nothing is lost.
    fireEvent.click(screen.getByLabelText("Statutory pay is added on top"));
    expect(outcome().textContent).toContain("The same as usual during leave");
  });

  test("a self-employed person types their Maternity Allowance, with no employer pay to add", () => {
    open({ employmentType: "self-employed" });
    expect(
      within(screen.getByLabelText("Type of leave"))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Maternity Allowance"]);
    expect(screen.queryByText("My employer pays more than the statutory amount")).toBeNull();
    fireEvent.change(screen.getByLabelText("Maternity Allowance a week"), {
      target: { value: "140" },
    });
    // 31 days at £20, in January, March, May, July and August.
    expect(months().getAllByText("£620")).toHaveLength(5);
  });

  test("says when every month is before tax", () => {
    open({ taxRegion: "SCOTLAND" });
    expect(screen.getByText("Every month is shown before tax, usual pay included.")).toBeDefined();
    expect(outcome().textContent).toContain("Estimated pay before tax is");
  });

  test("links Savings goals only while they are open to the person", () => {
    open({}, false);
    expect(screen.queryByRole("link", { name: "Go to Savings goals" })).toBeNull();
  });

  test("the savings link goes to Savings with no figure in the address", () => {
    open();
    expect(screen.getByRole("link", { name: "Go to Savings goals" }).getAttribute("href")).toBe(
      "/app/savings",
    );
  });
});
