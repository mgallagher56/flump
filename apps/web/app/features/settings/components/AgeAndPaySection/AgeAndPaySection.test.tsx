import { ToastProvider } from "@repo/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { PayHistoryMovedOnError } from "~/services/payHistory";
import {
  AGE_AND_PAY_SAVE_FAILED,
  AGE_AND_PAY_SAVED_MESSAGE,
  AgeAndPaySection,
} from "./AgeAndPaySection";

// The shared setup renders Link as bare children; here it is an anchor so the router path shows.
vi.mock("react-router", async () => {
  const actual: typeof import("react-router") = await vi.importActual("react-router");
  return {
    ...actual,
    Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
      <a data-router-link="true" href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock("~/hooks/useUserProfile", async () => {
  const actual: typeof import("~/hooks/useUserProfile") =
    await vi.importActual("~/hooks/useUserProfile");
  return {
    ...actual,
    useUserProfile: () => ({ updateProfile: vi.fn() }),
    writtenProfileVersion: () => "2026-11-18T12:00:00.000Z",
  };
});

const { changePay, readPayHistory } = vi.hoisted(() => ({
  changePay: vi.fn(),
  readPayHistory: vi.fn(),
}));
vi.mock("~/services/payHistory", async () => ({
  ...(await vi.importActual("~/services/payHistory")),
  changePay,
  readPayHistory,
}));

// Midday on 18 November 2026, London.
const NOW = new Date("2026-11-18T12:00:00Z");

const SAVED: UserProfile = {
  ...DEFAULT_PROFILE,
  birthYear: 1986,
  annualSalary: 52_000,
  pensionPercent: 6,
  pensionEmployerPercent: 4,
};

const setup = (profile: UserProfile = SAVED, onSave = vi.fn().mockResolvedValue(undefined)) => {
  render(<AgeAndPaySection now={NOW} profile={profile} onSave={onSave} />);
  return {
    onSave,
    year: screen.getByLabelText("Year of birth") as HTMLInputElement,
    salary: screen.queryByLabelText("Yearly salary before tax") as HTMLInputElement,
    own: screen.getByLabelText("Your contribution (% of salary)") as HTMLInputElement,
    employer: screen.getByLabelText("Employer contribution (% of salary)") as HTMLInputElement,
  };
};

describe("<AgeAndPaySection />", () => {
  beforeEach(() => {
    readPayHistory.mockReset().mockResolvedValue([]);
  });

  it("asks when new pay began once it is saved, and not after any other change", async () => {
    readPayHistory.mockResolvedValue([
      {
        id: "now",
        kind: "salary",
        amount: 60_000,
        startMonth: "2026-11",
        current: true,
        createdAt: "2026-11-18T12:00:00.000Z",
        updatedAt: "2026-11-18T12:00:00.000Z",
      },
    ]);
    const { own, salary, onSave } = setup();
    fireEvent.change(own, { target: { value: "7" } });
    fireEvent.blur(own);
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(readPayHistory).not.toHaveBeenCalled();
    fireEvent.change(salary, { target: { value: "60000" } });
    fireEvent.blur(salary);
    expect(await screen.findByText("When did this pay start?")).toBeDefined();
  });

  it("keeps the place of someone answering when the question had moved on", async () => {
    const entry = {
      id: "now",
      kind: "salary",
      amount: 60_000,
      startMonth: "2026-11",
      current: true,
      createdAt: "2026-11-18T12:00:00.000Z",
      updatedAt: "2026-11-18T12:00:00.000Z",
    };
    readPayHistory.mockResolvedValue([entry]);
    changePay.mockRejectedValue(new PayHistoryMovedOnError("Changed"));
    const { salary } = setup();
    fireEvent.change(salary, { target: { value: "60000" } });
    fireEvent.blur(salary);
    const old = await screen.findByTestId("paid-from-save");
    old.focus();
    readPayHistory.mockResolvedValue([{ ...entry, startMonth: "2026-09" }]);
    fireEvent.click(old);
    await waitFor(() => expect(screen.getByTestId("paid-from-save")).not.toBe(old));
    expect(document.activeElement?.contains(screen.getByTestId("paid-from"))).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  it("asks nothing when pay is put back as it was, so earlier pay stays", async () => {
    const row = { kind: "salary", updatedAt: "2026-04-01T09:00:00.000Z" };
    readPayHistory.mockResolvedValue([
      {
        ...row,
        id: "a",
        amount: 50_000,
        startMonth: null,
        current: false,
        createdAt: row.updatedAt,
      },
      {
        ...row,
        id: "b",
        amount: 60_000,
        startMonth: "2026-04",
        current: true,
        createdAt: row.updatedAt,
      },
    ]);
    const { salary } = setup();
    fireEvent.change(salary, { target: { value: "60000" } });
    fireEvent.blur(salary);
    await waitFor(() => expect(readPayHistory).toHaveBeenCalledOnce());
    await act(async () => undefined);
    expect(screen.queryByText("When did this pay start?")).toBeNull();
  });

  it("shows the saved values, the age this year and a link target id", () => {
    const { year, salary, own, employer } = setup();
    expect(year.value).toBe("1986");
    expect(year.getAttribute("inputmode")).toBe("numeric");
    expect(year.getAttribute("autocomplete")).toBe("bday-year");
    expect(salary.value).toBe("52,000");
    expect(own.value).toBe("6");
    expect(employer.value).toBe("4");
    expect(screen.getByText("You turn 40 this year.")).toBeDefined();
    expect(document.getElementById("settings-age-and-pay")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Your pension" }).getAttribute("href")).toBe(
      "/app/pension",
    );
  });

  it("links to the pension page through the router when inside one", () => {
    render(
      <MemoryRouter>
        <AgeAndPaySection now={NOW} profile={SAVED} onSave={vi.fn()} />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Your pension" });
    expect(link.getAttribute("href")).toBe("/app/pension");
    expect(link.getAttribute("data-testid")).toBe("age-and-pay-pension-link");
    expect(link.getAttribute("data-router-link")).toBe("true");
  });

  it("shows rates never answered as empty fields marked Not set", () => {
    const { own, employer } = setup({
      ...DEFAULT_PROFILE,
      pensionPercent: null,
      pensionEmployerPercent: null,
    });
    expect(own.value).toBe("");
    expect(employer.value).toBe("");
    expect(screen.getAllByText("Not set", { selector: ":not(option)" })).toHaveLength(2);
  });

  it("shows a chosen 5% and 3% as chosen", () => {
    const { own, employer } = setup({
      ...DEFAULT_PROFILE,
      pensionPercent: 5,
      pensionEmployerPercent: 3,
    });
    expect(own.value).toBe("5");
    expect(employer.value).toBe("3");
    expect(screen.queryAllByText("Not set", { selector: ":not(option)" })).toHaveLength(0);
  });

  it("keeps an unsaved salary and year empty, never 0", () => {
    const { year, salary } = setup({ ...DEFAULT_PROFILE, birthYear: null, annualSalary: null });
    expect(year.value).toBe("");
    expect(salary.value).toBe("");
    expect(screen.queryByText(/You turn/)).toBeNull();
  });

  it("saves the year of birth when the field is left, only if it changed", async () => {
    const { year, onSave } = setup();
    fireEvent.blur(year);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(year, { target: { value: "1990" } });
    expect(screen.getByText("You turn 36 this year.")).toBeDefined();
    fireEvent.blur(year);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ birthYear: 1990 }));
  });

  it("clears the year of birth to null when emptied", async () => {
    const { year, onSave } = setup();
    fireEvent.change(year, { target: { value: "" } });
    fireEvent.keyDown(year, { key: "Enter" });
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ birthYear: null }));
  });

  it.each(["1899", "2027", "86"])("rejects %s with an error and does not save", (typed) => {
    const { year, onSave } = setup();
    fireEvent.change(year, { target: { value: typed } });
    fireEvent.blur(year);
    expect(screen.getByText("Enter a year between 1900 and 2026.")).toBeDefined();
    expect(year.getAttribute("aria-invalid")).toBe("true");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves the salary on blur", async () => {
    const { salary, onSave } = setup();
    fireEvent.change(salary, { target: { value: "60000" } });
    fireEvent.blur(salary);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ annualSalary: 60_000 }));
  });

  it("saves both pension rates together once one is entered, after leaving the pair", async () => {
    const { own, employer, onSave } = setup({
      ...DEFAULT_PROFILE,
      pensionPercent: null,
      pensionEmployerPercent: null,
    });
    fireEvent.change(own, { target: { value: "7" } });
    // Moving to the employer field is not leaving the pair.
    fireEvent.blur(own, { relatedTarget: employer });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.blur(employer);
    // The employer field was never answered and left empty, so it stays not set: never 0 or 3%.
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ pensionPercent: 7, pensionEmployerPercent: null }),
    );
    expect(employer.value).toBe("");
  });

  it("saves exactly 5% and 3% when typed over rates never answered", async () => {
    const { own, employer, onSave } = setup({
      ...DEFAULT_PROFILE,
      pensionPercent: null,
      pensionEmployerPercent: null,
    });
    fireEvent.change(own, { target: { value: "5" } });
    fireEvent.blur(own, { relatedTarget: employer });
    fireEvent.change(employer, { target: { value: "3" } });
    fireEvent.blur(employer);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ pensionPercent: 5, pensionEmployerPercent: 3 }),
    );
  });

  it("does not save an emptied rate once the rates are a choice, and shows the saved rate again", () => {
    // Saved 6% and 4%. An emptied rate is not cleared by accident: leaving the field saves
    // nothing and puts 4 back.
    const { employer, onSave } = setup();
    fireEvent.change(employer, { target: { value: "" } });
    fireEvent.blur(employer);
    expect(onSave).not.toHaveBeenCalled();
    expect(employer.value).toBe("4");
  });

  it("saves a typed 0 as 0%", async () => {
    const { employer, onSave } = setup();
    fireEvent.change(employer, { target: { value: "0" } });
    fireEvent.blur(employer);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ pensionPercent: 6, pensionEmployerPercent: 0 }),
    );
  });

  it("shows the pounds a month beside each saved rate", () => {
    setup();
    // £52,000 at 6%: 52,000 × 0.06 = 3,120 a year; ÷ 12 = £260 a month.
    expect(screen.getByText("About £260 a month")).toBeDefined();
    // £52,000 at 4%: 2,080 a year; ÷ 12 = £173.33, shown to the whole pound.
    expect(screen.getByText("About £173 a month")).toBeDefined();
  });

  it("switches the fields to pounds a month without saving, and back", () => {
    const { onSave } = setup();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "£ a month" }));
    fireEvent.click(screen.getByRole("tab", { name: "£ a month" }));
    const own = screen.getByLabelText("Your contribution (£ a month)") as HTMLInputElement;
    const employer = screen.getByLabelText("Employer contribution (£ a month)") as HTMLInputElement;
    expect(own.value).toBe("260");
    expect(employer.value).toBe("173.33");
    // The rate now sits beside the pounds.
    expect(screen.getByText("6% of salary")).toBeDefined();
    expect(screen.getByText("4% of salary")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "% of salary" }));
    fireEvent.click(screen.getByRole("tab", { name: "% of salary" }));
    expect(
      (screen.getByLabelText("Your contribution (% of salary)") as HTMLInputElement).value,
    ).toBe("6");
  });

  it("saves pounds a month as the percentage of the saved salary", async () => {
    const { onSave } = setup();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "£ a month" }));
    fireEvent.click(screen.getByRole("tab", { name: "£ a month" }));
    const own = screen.getByLabelText("Your contribution (£ a month)");
    fireEvent.change(own, { target: { value: "300" } });
    fireEvent.blur(own);
    // £300 a month on £52,000: 3,600 ÷ 52,000 = 6.923076...%, stored to four places as 6.9231%.
    // Only the percentage is saved; the employer's 4% is unchanged.
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ pensionPercent: 6.9231, pensionEmployerPercent: 4 }),
    );
  });

  it("round-trips a typed £100 a month to the penny, showing the rate to two places", async () => {
    const { onSave } = setup({ ...SAVED, annualSalary: 37_260 });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "£ a month" }));
    fireEvent.click(screen.getByRole("tab", { name: "£ a month" }));
    const own = screen.getByLabelText("Your contribution (£ a month)") as HTMLInputElement;
    fireEvent.change(own, { target: { value: "100" } });
    fireEvent.blur(own);
    // £100 a month on £37,260: 1,200 ÷ 37,260 = 3.22061...%, stored as 3.2206%.
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ pensionPercent: 3.2206, pensionEmployerPercent: 4 }),
    );
    // Back from the stored rate: 37,260 × 0.032206 ÷ 12 = £99.9996, shown as £100.
    await waitFor(() => expect(own.value).toBe("100"));
    // The rate itself shows to at most two places.
    expect(screen.getByText("3.22% of salary")).toBeDefined();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "% of salary" }));
    fireEvent.click(screen.getByRole("tab", { name: "% of salary" }));
    expect(
      (screen.getByLabelText("Your contribution (% of salary)") as HTMLInputElement).value,
    ).toBe("3.22");
  });

  it("shows a stored 3.2206% as £100 a month after a reload, with no typed text kept", () => {
    // Fresh mount from the stored rate only: 37,260 × 0.032206 ÷ 12 = £99.9996, shown as £100.
    // At two places (3.22%) it would be 37,260 × 0.0322 ÷ 12 = £99.98.
    setup({ ...SAVED, annualSalary: 37_260, pensionPercent: 3.2206 });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "£ a month" }));
    fireEvent.click(screen.getByRole("tab", { name: "£ a month" }));
    const own = screen.getByLabelText("Your contribution (£ a month)") as HTMLInputElement;
    expect(Number(own.value.replaceAll(",", ""))).toBe(100);
  });

  it("turns off pounds a month without a saved salary and says why", () => {
    setup({ ...SAVED, annualSalary: null });
    const monthly = screen.getByRole("tab", { name: "£ a month" });
    expect(monthly.hasAttribute("disabled") || monthly.getAttribute("data-disabled") !== null).toBe(
      true,
    );
    expect(screen.getByTestId("pension-unit-note").textContent).toBe(
      "Add your salary to enter pounds a month.",
    );
    // No pounds are invented beside the rates.
    expect(screen.queryByText(/^About £/)).toBeNull();
    expect(screen.getByLabelText("Your contribution (% of salary)")).toBeDefined();
  });

  it("saves the employment type on change, and Not set as null", async () => {
    const { onSave } = setup({ ...SAVED, employmentType: "employed" });
    const select = screen.getByLabelText("Employment type") as HTMLSelectElement;
    expect(select.value).toBe("employed");
    fireEvent.change(select, { target: { value: "self-employed" } });
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ employmentType: "self-employed" }));
    fireEvent.change(select, { target: { value: "" } });
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ employmentType: null }));
  });

  it("raises a Saved toast after a save", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <ToastProvider>
        <AgeAndPaySection now={NOW} profile={SAVED} onSave={onSave} />
      </ToastProvider>,
    );
    const year = screen.getByLabelText("Year of birth");
    fireEvent.change(year, { target: { value: "1980" } });
    fireEvent.blur(year);
    expect(await screen.findByText(AGE_AND_PAY_SAVED_MESSAGE)).toBeDefined();
  });

  it("puts the saved value back and says so when a save fails", async () => {
    const { salary } = setup(SAVED, vi.fn().mockRejectedValue(new Error("boom")));
    fireEvent.change(salary, { target: { value: "70000" } });
    fireEvent.blur(salary);
    const alert = await screen.findByTestId("age-and-pay-error");
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe(AGE_AND_PAY_SAVE_FAILED);
    await waitFor(() => expect(salary.value).toBe("52,000"));
  });
});

const pickTab = (name: string) => {
  fireEvent.mouseDown(screen.getByRole("tab", { name }));
  fireEvent.click(screen.getByRole("tab", { name }));
};

describe("<AgeAndPaySection /> pay frequency and hourly pay", () => {
  it("saves how often pay arrives and shows the salary per pay day", async () => {
    const { onSave } = setup();
    expect(screen.queryByText(/a week before tax/)).toBeNull();
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "weekly" },
    });
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ payFrequency: "weekly" }));
    // £52,000 / 52 = £1,000 a week.
    expect(screen.getByText("£1,000 a week before tax")).toBeDefined();
  });

  it("saves hourly pay only once the rate and usual hours are both in", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "fortnightly" });
    pickTab("Hour");
    expect(screen.queryByLabelText("Yearly salary before tax")).toBeNull();
    const rate = screen.getByLabelText<HTMLInputElement>("Hourly rate before tax");
    const hours = screen.getByLabelText<HTMLInputElement>("Usual hours a week");
    fireEvent.change(rate, { target: { value: "12.50" } });
    fireEvent.blur(rate);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("Enter your rate and usual hours to work out your pay.")).toBeDefined();
    fireEvent.change(hours, { target: { value: "30" } });
    fireEvent.blur(hours);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        payBasis: "hourly",
        hourlyRate: 12.5,
        usualHoursAWeek: 30,
      }),
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    // £12.50 x 30 hours x 52 = £19,500 a year; / 26 = £750 every 2 weeks.
    expect(
      screen.getByText(
        "£19,500 a year before tax, with these hours every week of the year, paid holiday included. That is £750 every 2 weeks.",
      ),
    ).toBeDefined();
  });

  it("saves pay typed as an amount per pay day, with the yearly pay it gives", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly" });
    pickTab("Pay day");
    expect(screen.queryByLabelText("Yearly salary before tax")).toBeNull();
    expect(
      screen.getByText(
        "Your pay before tax, pension and salary sacrifice are taken off, not what reaches your bank account.",
      ),
    ).toBeDefined();
    const amount = screen.getByLabelText<HTMLInputElement>("Pay each week, before tax");
    fireEvent.blur(amount);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(amount, { target: { value: "520.50" } });
    fireEvent.blur(amount);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        payBasis: "salary",
        payFrequency: "weekly",
        payDayAmount: 520.5,
      }),
    );
    // £520.50 x 52 = £27,066.
    expect(
      screen.getByText(
        "Your pay before tax, pension and salary sacrifice are taken off, not what reaches your bank account. £27,066 a year before tax, from 52 pay days.",
      ),
    ).toBeDefined();
  });

  it("sends the amount with a new frequency, so the yearly pay moves with the pay days", async () => {
    const { onSave } = setup({
      ...SAVED,
      payFrequency: "weekly",
      payDayAmount: 1000,
      pensionPercent: 6,
    });
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "four-weekly" },
    });
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        payBasis: "salary",
        payFrequency: "four-weekly",
        payDayAmount: 1000,
      }),
    );
    const amount = screen.getByLabelText<HTMLInputElement>("Pay every 4 weeks, before tax");
    expect(amount.value).toBe("1,000");
    // £1,000 x 13 = £13,000.
    expect(screen.getByText(/£13,000 a year before tax, from 13 pay days\.$/)).toBeDefined();
  });

  it("saves pay twice a month as monthly pay with its own answer, over 24 pay days", async () => {
    const { onSave } = setup({ ...SAVED, payDayAmount: 1000, annualSalary: 12_000 });
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "twice-monthly" },
    });
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        payBasis: "salary",
        payFrequency: "monthly",
        paidTwiceAMonth: true,
        payDayAmount: 1000,
      }),
    );
    expect(screen.getByLabelText<HTMLInputElement>("Pay each pay day, before tax").value).toBe(
      "1,000",
    );
    // £1,000 x 24 = £24,000.
    expect(screen.getByText(/£24,000 a year before tax, from 24 pay days\.$/)).toBeDefined();
  });

  it("shows saved pay twice a month, and says so when it ends", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "monthly", paidTwiceAMonth: true });
    const often = screen.getByLabelText<HTMLSelectElement>("How often you are paid");
    expect(often.value).toBe("twice-monthly");
    // £52,000 / 24 = £2,166.67.
    expect(screen.getByText("£2,167 twice a month before tax")).toBeDefined();
    fireEvent.change(often, { target: { value: "weekly" } });
    await waitFor(() =>
      expect(onSave).toHaveBeenLastCalledWith({ payFrequency: "weekly", paidTwiceAMonth: false }),
    );
    // The change to weekly could yet fail, so monthly still says it is not twice a month.
    fireEvent.change(often, { target: { value: "monthly" } });
    await waitFor(() =>
      expect(onSave).toHaveBeenLastCalledWith({ payFrequency: "monthly", paidTwiceAMonth: false }),
    );
  });

  it("two saves at once that both fail show and keep the saved amount", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly", payDayAmount: 1000 });
    const [first, second] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    onSave.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const amount = screen.getByLabelText<HTMLInputElement>("Pay each week, before tax");
    fireEvent.change(amount, { target: { value: "600" } });
    fireEvent.blur(amount);
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "monthly" },
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    await act(async () => first.reject(new Error("no")));
    await act(async () => second.reject(new Error("no")));
    const shown = screen.getByLabelText<HTMLInputElement>("Pay each week, before tax");
    expect(shown.value).toBe("1,000");
    // 600 was never saved, so typing it again saves it.
    fireEvent.change(shown, { target: { value: "600" } });
    fireEvent.blur(shown);
    expect(onSave).toHaveBeenLastCalledWith({
      payBasis: "salary",
      payFrequency: "weekly",
      payDayAmount: 600,
    });
    expect(onSave).toHaveBeenCalledTimes(3);
  });

  it("an amount saved after a frequency that failed keeps the frequency it was typed for", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly" });
    const first = Promise.withResolvers<void>();
    onSave.mockReturnValueOnce(first.promise);
    pickTab("Pay day");
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "monthly" },
    });
    const amount = screen.getByLabelText<HTMLInputElement>("Pay each month, before tax");
    fireEvent.change(amount, { target: { value: "2000" } });
    await act(async () => {
      fireEvent.blur(amount);
    });
    expect(onSave).toHaveBeenLastCalledWith({
      payBasis: "salary",
      payFrequency: "monthly",
      payDayAmount: 2000,
    });
    await act(async () => first.reject(new Error("no")));
    expect(screen.getByText(/£24,000 a year before tax, from 12 pay days\.$/)).toBeDefined();
    // The salary the pension fields use is the same £24,000.
    pickTab("Year");
    expect(screen.getByLabelText<HTMLInputElement>("Yearly salary before tax").value).toBe(
      "24,000",
    );
  });

  it("an hourly person's frequency saved after an amount that failed leaves them on the amount", async () => {
    const { onSave } = setup({
      ...SAVED,
      payFrequency: "weekly",
      payBasis: "hourly",
      hourlyRate: 20,
      usualHoursAWeek: 50,
    });
    const first = Promise.withResolvers<void>();
    onSave.mockReturnValueOnce(first.promise);
    pickTab("Pay day");
    const amount = screen.getByLabelText<HTMLInputElement>("Pay each week, before tax");
    fireEvent.change(amount, { target: { value: "600" } });
    fireEvent.blur(amount);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("How often you are paid"), {
        target: { value: "monthly" },
      });
    });
    await act(async () => first.reject(new Error("no")));
    expect(screen.getByLabelText<HTMLInputElement>("Pay each month, before tax").value).toBe("600");
  });

  it("a switch and a frequency that both fail go back to the saved amount", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly", payDayAmount: 1000 });
    const [first, second] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    onSave.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    pickTab("Year");
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "monthly" },
    });
    await act(async () => first.reject(new Error("no")));
    // The frequency is still on its way, so it stays as picked.
    expect(screen.getByLabelText<HTMLSelectElement>("How often you are paid").value).toBe(
      "monthly",
    );
    await act(async () => second.reject(new Error("no")));
    expect(screen.getByLabelText<HTMLInputElement>("Pay each week, before tax").value).toBe(
      "1,000",
    );
  });

  it("a frequency that fails leaves a pay day tab not yet filled in open", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly" });
    onSave.mockRejectedValueOnce(new Error("no"));
    pickTab("Pay day");
    await act(async () => {
      fireEvent.change(screen.getByLabelText("How often you are paid"), {
        target: { value: "monthly" },
      });
    });
    expect(screen.getByText(AGE_AND_PAY_SAVE_FAILED)).toBeDefined();
    expect(screen.getByLabelText("Pay each week, before tax")).toBeDefined();
  });

  it("a salary saved after a switch that failed keeps the yearly salary", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly", payDayAmount: 1000 });
    const first = Promise.withResolvers<void>();
    onSave.mockReturnValueOnce(first.promise);
    pickTab("Year");
    const salary = screen.getByLabelText<HTMLInputElement>("Yearly salary before tax");
    fireEvent.change(salary, { target: { value: "60000" } });
    await act(async () => {
      fireEvent.blur(salary);
    });
    await act(async () => first.reject(new Error("no")));
    // The salary went through, which cleared the £1,000 a week.
    expect(screen.getByLabelText<HTMLInputElement>("Yearly salary before tax").value).toBe(
      "60,000",
    );
    fireEvent.change(screen.getByLabelText("How often you are paid"), {
      target: { value: "monthly" },
    });
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith({ payFrequency: "monthly" }));
  });

  it("a failed save does not undo a later one that went through", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly", payDayAmount: 1000 });
    const first = Promise.withResolvers<void>();
    onSave.mockReturnValueOnce(first.promise);
    const amount = screen.getByLabelText<HTMLInputElement>("Pay each week, before tax");
    fireEvent.change(amount, { target: { value: "600" } });
    fireEvent.blur(amount);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("How often you are paid"), {
        target: { value: "monthly" },
      });
    });
    await act(async () => first.reject(new Error("no")));
    // The second save sent £600 with the frequency, so Flump holds it.
    expect(screen.getByLabelText<HTMLInputElement>("Pay each month, before tax").value).toBe("600");
  });

  it("goes back to a yearly salary from an amount per pay day, clearing the amount", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly", payDayAmount: 1000 });
    pickTab("Year");
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ payBasis: "salary", payDayAmount: null }),
    );
    expect(screen.getByLabelText<HTMLInputElement>("Yearly salary before tax").value).toBe(
      "52,000",
    );
  });

  it("shows the saved way of typing pay again when a save fails", async () => {
    const { onSave } = setup({ ...SAVED, payFrequency: "weekly", payDayAmount: 1000 });
    onSave.mockRejectedValueOnce(new Error("no"));
    pickTab("Year");
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>("Pay each week, before tax").value).toBe(
        "1,000",
      ),
    );
    expect(screen.getByText(AGE_AND_PAY_SAVE_FAILED)).toBeDefined();
  });

  it("goes back to a yearly salary at once, keeping the salary", async () => {
    const { onSave } = setup({
      ...SAVED,
      payBasis: "hourly",
      hourlyRate: 20,
      usualHoursAWeek: 50,
    });
    expect(screen.getByLabelText<HTMLInputElement>("Hourly rate before tax").value).toBe("20");
    pickTab("Year");
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ payBasis: "salary" }));
    expect(screen.getByLabelText<HTMLInputElement>("Yearly salary before tax").value).toBe(
      "52,000",
    );
  });

  it("switching to hourly with a saved rate and hours saves at once", async () => {
    const { onSave } = setup({ ...SAVED, hourlyRate: 15, usualHoursAWeek: 20 });
    pickTab("Hour");
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        payBasis: "hourly",
        hourlyRate: 15,
        usualHoursAWeek: 20,
      }),
    );
  });

  it("with an hours log, the yearly hint counts the logged average", () => {
    setup({
      ...SAVED,
      payBasis: "hourly",
      hourlyRate: 15,
      usualHoursAWeek: 20,
      loggedHoursAWeek: 25,
    });
    // £15 x 25 logged hours x 52 = £19,500 (the usual 20 hours would be £15,600).
    expect(
      screen.getByText(
        "£19,500 a year before tax, with the average hours you logged every week of the year, paid holiday included.",
      ),
    ).toBeDefined();
  });
});

describe("<AgeAndPaySection /> outside the UK", () => {
  const abroad: UserProfile = { ...SAVED, country: "IE", monthlyTakeHome: 2500 };

  it("asks for the take-home pay, and no salary, pay basis or pension contribution", () => {
    const { container } = render(<AgeAndPaySection now={NOW} profile={abroad} onSave={vi.fn()} />);
    expect(screen.getByLabelText<HTMLInputElement>("Monthly take-home pay").value).toBe("2,500");
    expect(screen.getByLabelText("Year of birth")).toBeDefined();
    expect(screen.queryByLabelText(/salary/i)).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(container.textContent).not.toMatch(/pension|salary/i);
  });

  it("saves a typed take-home on its own, and nothing when it has not changed", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<AgeAndPaySection now={NOW} profile={abroad} onSave={onSave} />);
    const field = screen.getByLabelText("Monthly take-home pay");
    fireEvent.blur(field);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "2700" } });
    fireEvent.blur(field);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ monthlyTakeHome: 2700 }));
  });
});
