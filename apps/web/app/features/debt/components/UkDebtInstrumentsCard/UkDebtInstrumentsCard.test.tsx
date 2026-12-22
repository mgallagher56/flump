import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import customRender from "~/testUtils/customRender";
import { UkDebtInstrumentsCard } from "./UkDebtInstrumentsCard";

const panel = (name: RegExp) => within(screen.getByRole("tabpanel", { name }));

describe("UkDebtInstrumentsCard", () => {
  it("has no heading of its own above level 3 (the drawer title names it)", () => {
    customRender(<UkDebtInstrumentsCard />);
    expect(screen.queryAllByRole("heading", { level: 1 })).toHaveLength(0);
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 3, name: "When the 0% deal ends" })).toBeDefined();
  });

  it("exposes four tabs and switches panels (arrow keys are covered by the Tabs primitive)", () => {
    customRender(<UkDebtInstrumentsCard />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(4);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Arranged overdraft cost/ }), {
      button: 0,
    });
    expect(screen.getByRole("tabpanel", { name: /Arranged overdraft cost/ })).toBeDefined();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Car finance final payment/ }), {
      button: 0,
    });
    expect(
      screen.getByRole("tab", { name: /Car finance final payment/ }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("states the days left on a 0% deal as a plain estimate, with no alarm styling", () => {
    customRender(<UkDebtInstrumentsCard />);
    const p = panel(/When a 0% deal ends/);
    fireEvent.change(p.getByLabelText("Months left on the 0% deal"), { target: { value: "1" } });
    expect(p.getByText(/are left on the 0% deal\. Estimate:/)).toBeDefined();
    expect(p.queryByText(/alert|diagnosis|revert/i)).toBeNull();
  });

  it("clearing a figure shows no result instead of treating it as 0", () => {
    customRender(<UkDebtInstrumentsCard />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Arranged overdraft cost/ }), {
      button: 0,
    });
    const p = panel(/Arranged overdraft cost/);
    expect(p.getByText(/a year$/)).toBeDefined();
    fireEvent.change(p.getByLabelText("Average arranged overdraft balance"), {
      target: { value: "" },
    });
    expect(p.getByText("Enter all the figures to see the result.")).toBeDefined();
    expect(p.queryByText(/a year$/)).toBeNull();
    expect((p.getByLabelText("Average arranged overdraft balance") as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("calculates the overdraft cost from the balance and EAR, with no unbacked market rate", () => {
    customRender(<UkDebtInstrumentsCard />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Arranged overdraft cost/ }), {
      button: 0,
    });
    const p = panel(/Arranged overdraft cost/);
    expect(p.queryByText(/UK standard/)).toBeNull();
    fireEvent.change(p.getByLabelText("Average arranged overdraft balance"), {
      target: { value: "1500" },
    });
    fireEvent.change(p.getByLabelText(/^Overdraft interest rate \(EAR\)/), {
      target: { value: "40" },
    });
    expect(p.getByText("£600 a year")).toBeDefined();
    expect(p.queryByText(/^Unlike a fixed loan payment/)).toBeNull();
    expect(p.getByRole("button", { name: "About Overdraft interest" })).toBeDefined();
  });

  it("explains the EAR field in an info icon the field names in aria-describedby", () => {
    customRender(<UkDebtInstrumentsCard />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Arranged overdraft cost/ }), {
      button: 0,
    });
    const p = panel(/Arranged overdraft cost/);
    const ear = p.getByLabelText(/^Overdraft interest rate \(EAR\)/);
    expect(ear.getAttribute("aria-describedby")).toBe("uk-debt-overdraft-ear-info");
    expect(document.getElementById("uk-debt-overdraft-ear-info")?.textContent).toBe(
      "The rate on your bank's overdraft page.",
    );
    expect(p.queryByText("The rate on your bank's overdraft page.", { selector: "p" })).toBeNull();
  });

  it("states the final payment result as a fact", () => {
    customRender(<UkDebtInstrumentsCard />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Car finance final payment/ }), {
      button: 0,
    });
    const p = panel(/Car finance final payment/);
    fireEvent.change(p.getByLabelText("Months left in the agreement"), { target: { value: "18" } });
    // The explanation sits behind the info icon beside the heading (owner item 23).
    expect(p.queryByText(/Saving £\d+ a month for the remaining term/)).toBeNull();
    fireEvent.click(p.getByRole("button", { name: "About Spreading the final payment" }));
    expect(
      screen.getByText(/Saving £\d+ a month for the remaining term would add up to/),
    ).toBeDefined();
  });

  it("switches student loan plan and shows the repayment taken from pay", () => {
    customRender(<UkDebtInstrumentsCard />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Student loan outlook/ }), { button: 0 });
    const p = panel(/Student loan outlook/);
    fireEvent.change(p.getByLabelText("Student loan plan"), { target: { value: "plan1" } });
    expect(
      p.getByText(
        /^This estimate assumes your salary stays the same, interest stays at 4\.1% a year .* its full 25 years left\.$/,
      ),
    ).toBeDefined();
    fireEvent.change(p.getByLabelText("Yearly salary before tax"), {
      target: { value: "120000" },
    });
    expect(p.getByText("Repayment taken from your pay")).toBeDefined();
    expect(p.getByText(/in this estimate the balance is/)).toBeDefined();
  });

  describe("in 2027/28 (Plan 1 and Plan 4 thresholds not published)", () => {
    afterEach(() => vi.useRealTimers());

    it.each(["plan1", "plan4"])("shows the refusal line for %s; other tools still work", (plan) => {
      // Fixed date in tax year 2027/28.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
      customRender(<UkDebtInstrumentsCard />);
      fireEvent.mouseDown(screen.getByRole("tab", { name: /Student loan outlook/ }), {
        button: 0,
      });
      const p = panel(/Student loan outlook/);
      fireEvent.change(p.getByLabelText("Student loan plan"), { target: { value: plan } });
      expect(
        p.getByText(
          "The 2027/28 repayment threshold for this student loan plan is not published yet, so there is no estimate for this year.",
        ),
      ).toBeDefined();
      expect(p.queryByText("Repayment taken from your pay")).toBeNull();
      // Plan 2 has a 2027/28 threshold, so it is still estimated.
      fireEvent.change(p.getByLabelText("Student loan plan"), { target: { value: "plan2" } });
      expect(p.getByText("Repayment taken from your pay")).toBeDefined();
    });
  });
});
