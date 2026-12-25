import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_NEW_PAY } from "@flump/copy/planAChangeForms";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { Dimensions } from "react-native";
import { everyString } from "../../testing/everyString";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanNewPay } from "./PlanNewPay";
import type { PlanNewPayProps } from "./PlanNewPay";
import { planNewPayStates } from "./PlanNewPay.states";

const f = (name: string) => screen.getByTestId(`new-pay-${name}`);

function Held({ onDraft, ...props }: PlanNewPayProps) {
  const [draft, setDraft] = useState(props.draft);
  return (
    <PlanNewPay
      {...props}
      draft={draft}
      onDraft={(next) => {
        onDraft(next);
        setDraft(next);
      }}
    />
  );
}

async function show(props: PlanNewPayProps, hidden = false) {
  const onDraft = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <Held {...props} onDraft={onDraft} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
  return { onDraft, user: userEvent.setup() };
}

describe("PlanNewPay", () => {
  it("starts with nothing picked, typed or worked out", async () => {
    await show(planNewPayStates.start);
    expect(screen.getAllByRole("radio", { checked: false })).toHaveLength(2);
    expect(screen.queryByTestId("new-pay-hoursNow")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("new-pay-salary")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("new-pay-new-pay")).not.toBeOnTheScreen();
  });

  it("says what it took as read when an answer is not saved", async () => {
    await show(planNewPayStates.unanswered);
    expect(
      screen.getByText(
        `${PLAN_NEW_PAY.assumes} Assuming England, Wales and Northern Ireland rates. Assuming no student loan.`,
      ),
    ).toBeOnTheScreen();
  });

  it("works the pay out from the hours, each row one stop with both sides", async () => {
    const { onDraft, user } = await show(planNewPayStates.start);
    await user.press(f("newPayBy-hours"));
    await user.type(f("hoursNow"), "37.5");
    expect(screen.queryByTestId("new-pay-new-pay")).not.toBeOnTheScreen();
    await user.type(f("hoursNew"), "30");
    // £36,000 a year: £3,000 a month. Tax (36,000 - 12,570) x 20% / 12 = £390.50, National
    // Insurance 23,430 x 8% / 12 = £156.20, so £2,453.30 is left.
    // 36,000 x 30 / 37.5 = £28,800 a year: £2,400 a month. Tax 16,230 x 20% / 12 = £270.50,
    // National Insurance 16,230 x 8% / 12 = £108.20, so £2,021.30 is left.
    for (const row of [
      "Pay before tax, Now £3,000, New pay £2,400",
      "Income Tax, Now £391, New pay £271",
      "National Insurance, Now £156, New pay £108",
      "Pension, Now £0, New pay £0",
      "Student loan, Now £0, New pay £0",
      "Take-home pay, Now £2,453, New pay £2,021",
    ]) {
      expect(screen.getByLabelText(row).props.accessible).toBe(true);
    }
    expect(within(f("new-pay-takeHome")).getByText("£2,021")).toHaveStyle({
      fontVariant: ["tabular-nums"],
    });
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 2021 }));
    expect(screen.getByText(PLAN_NEW_PAY.assumes)).toBeOnTheScreen();
  });

  it("takes new pay before tax, and clears the figures when the way changes", async () => {
    const { onDraft, user } = await show(planNewPayStates.fewerHours);
    await user.press(f("newPayBy-salary"));
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ by: "salary", hoursNow: null, hoursNew: null, amount: null }),
    );
    expect(f("salary").props.value).toBe("");
    await user.type(f("salary"), "28800");
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ salary: 28_800, amount: 2021 }),
    );
    expect(f("new-pay-takeHome")).toBeOnTheScreen();
  });

  it("says Guidance, not advice only where the page has not said it", async () => {
    await show(planNewPayStates.fewerHours);
    expect(screen.getByText(`${ZONE.unverifiedBanner} Guidance, not advice.`)).toBeOnTheScreen();
    await screen.unmount();
    await show(planNewPayStates.underAResult);
    expect(screen.getByText(ZONE.unverifiedBanner)).toBeOnTheScreen();
    expect(screen.queryByText(/Guidance, not advice/)).not.toBeOnTheScreen();
  });

  it("asks for the take-home pay where it cannot be worked out, with no UK words", async () => {
    const { onDraft, user } = await show(planNewPayStates.typed);
    expect(screen.queryByRole("radio")).not.toBeOnTheScreen();
    expect(screen.getByText(PLAN_FORM.lowerPayHint)).toBeOnTheScreen();
    await user.type(f("amount"), "2100");
    expect(onDraft).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 2100 }));
    expect(screen.queryByTestId("new-pay-new-pay")).not.toBeOnTheScreen();
    expect(everyString().join(" ")).not.toMatch(/National Insurance|Income Tax|HMRC|\bUK\b/);
  });

  it("shows the Retirement line the same before and after a figure, only while it is open", async () => {
    const onOpenRetirement = jest.fn();
    const line = "The Retirement page can show lower pay from an age you choose.";
    const { user } = await show({ ...planNewPayStates.start, onOpenRetirement });
    expect(screen.getByText(line)).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "Retirement page" }));
    expect(onOpenRetirement).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await show(planNewPayStates.fewerHours);
    expect(screen.getByText(line)).toBeOnTheScreen();
    await screen.unmount();
    await show(planNewPayStates.underAResult);
    expect(screen.queryByText(line)).not.toBeOnTheScreen();
  });

  it("says what is missing under each field", async () => {
    await show(planNewPayStates.wrong);
    for (const problem of ["newPayBy", "hoursNow", "hoursNew"] as const) {
      expect(screen.getByText(PLAN_FORM_PROBLEM[problem])).toBeOnTheScreen();
    }
  });

  it("Hide amounts hides every worked-out figure", async () => {
    await show(planNewPayStates.fewerHours, true);
    expect(screen.getByLabelText("Take-home pay, Now Hidden, New pay Hidden")).toBeOnTheScreen();
    expect(everyString().filter((text) => /£\d/.test(text))).toEqual([]);
  });

  it("names both sides in each row once the figures go under the words at large text", async () => {
    const window = jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await show(planNewPayStates.fewerHours);
    window.mockRestore();
    const row = within(f("new-pay-takeHome"));
    expect(row.getByText(PLAN_NEW_PAY.now)).toBeOnTheScreen();
    expect(row.getByText(PLAN_NEW_PAY.next)).toBeOnTheScreen();
  });

  it.each(Object.entries(planNewPayStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanNewPay {...props} />);
  });
});
