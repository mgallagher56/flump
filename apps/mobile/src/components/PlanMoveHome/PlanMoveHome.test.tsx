import { STAMP_DUTY } from "@flump/copy/mortgageEstimates";
import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM_PROBLEM, PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import { PLAN_MOVE_HOME } from "@flump/copy/planAChangeForms";
import { moveHomeChanges } from "@flump/finance-engine/plans";
import type { MoveHomeDraft } from "@flump/finance-engine/plans";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { everyString } from "../../testing/everyString";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanMoveHome } from "./PlanMoveHome";
import type { PlanMoveHomeProps } from "./PlanMoveHome";
import { planMoveHomeStates } from "./PlanMoveHome.states";

const f = (name: string) => screen.getByTestId(`move-${name}`);

function Held({ onDraft, ...props }: PlanMoveHomeProps) {
  const [draft, setDraft] = useState(props.draft);
  return (
    <PlanMoveHome
      {...props}
      draft={draft}
      onDraft={(next) => {
        onDraft(next);
        setDraft(next);
      }}
    />
  );
}

async function show(props: PlanMoveHomeProps, hidden = false) {
  const held = { draft: props.draft };
  const onDraft = (draft: MoveHomeDraft) => {
    held.draft = draft;
  };
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <Held {...props} onDraft={onDraft} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
  const changes = () =>
    moveHomeChanges({ ...held.draft, month: "2027-03" }, () => "id", PLAN_LINE_WORDS).map(
      (change) =>
        change.kind === "add"
          ? [change.name, change.amount, change.endMonth]
          : [change.lineName, change.kind],
    );
  return { held, changes, user: userEvent.setup() };
}

describe("PlanMoveHome", () => {
  it("starts with nothing picked, ticked or worked out", async () => {
    await show(planMoveHomeStates.start);
    expect(screen.queryByRole("radio", { checked: true })).not.toBeOnTheScreen();
    expect(screen.queryByRole("checkbox", { checked: true })).not.toBeOnTheScreen();
    expect(screen.queryByTestId("move-deposit")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("move-costs")).not.toBeOnTheScreen();
    expect(screen.queryByText(/£\d/)).not.toBeOnTheScreen();
  });

  it("buying: the tax, the payment, the total and the changes they stand for", async () => {
    const { changes, user } = await show(planMoveHomeStates.start);
    await user.press(screen.getByRole("checkbox", { name: "Rent" }));
    await user.press(f("homeWay-buy"));
    await user.type(f("price"), "300000");
    await user.type(f("deposit"), "30000");
    await user.press(f("place-ENGLAND_NI"));
    expect(within(f("firstTime")).queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.queryByTestId("move-move-tax")).not.toBeOnTheScreen();
    await user.press(f("firstTime-no"));
    // Nothing to £125,000, 2% of the next £125,000 (£2,500) and 5% of £50,000 (£2,500): £5,000.
    expect(within(f("move-tax")).getByText("Estimated Stamp Duty: £5,000")).toHaveStyle({
      fontVariant: ["tabular-nums"],
    });
    expect(within(f("move-tax")).getByText(STAMP_DUTY.notIncluded)).toBeOnTheScreen();
    await user.press(f("payBy-rate"));
    await user.type(f("rate"), "4.5");
    await user.type(f("years"), "25");
    // £270,000 at 0.375% a month over 300 payments:
    // 270,000 x 0.00375 / (1 - 1.00375^-300) = £1,500.75.
    const payment = within(f("move-payment"));
    expect(payment.getByText("A mortgage of £270,000 would be £1,501 a month.")).toBeOnTheScreen();
    expect(payment.getByText(PLAN_MOVE_HOME.workedNotice)).toBeOnTheScreen();
    await user.type(f("costs"), "3000");
    // 30,000 + 5,000 + 3,000 = 38,000.
    expect(
      within(f("move-up-front")).getByText("Paid in the month you move: £38,000"),
    ).toBeOnTheScreen();
    expect(changes()).toEqual([
      ["Rent", "stop"],
      ["Home deposit", 30_000, "2027-03"],
      ["Stamp Duty", 5000, "2027-03"],
      ["Moving costs", 3000, "2027-03"],
      ["Mortgage", 1500.75, null],
    ]);
  });

  it("asks the first-time question again when the place changes, and not in Wales", async () => {
    const { held, user } = await show(planMoveHomeStates.buy);
    await user.press(f("place-SCOTLAND"));
    expect(held.draft.firstTime).toBeNull();
    expect(screen.queryByTestId("move-move-tax")).not.toBeOnTheScreen();
    await user.press(f("place-WALES"));
    expect(screen.queryByTestId("move-firstTime")).not.toBeOnTheScreen();
    // Nothing to £225,000 and 6% of £75,000: £4,500.
    expect(screen.getByText("Estimated Land Transaction Tax: £4,500")).toBeOnTheScreen();
  });

  it("a payment the person knows is taken as typed", async () => {
    const { changes, user } = await show(planMoveHomeStates.buy);
    await user.press(f("payBy-payment"));
    expect(screen.queryByTestId("move-rate")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("move-move-payment")).not.toBeOnTheScreen();
    await user.type(f("payment"), "1400");
    expect(changes()).toContainEqual(["Mortgage", 1400, null]);
  });

  it("a deposit of the whole price leaves no mortgage to ask about", async () => {
    const { changes } = await show(planMoveHomeStates.wholePrice);
    expect(screen.getByText(PLAN_MOVE_HOME.noLoan)).toBeOnTheScreen();
    expect(screen.queryByTestId("move-payBy")).not.toBeOnTheScreen();
    // 300,000 + 5,000 + 3,000 = 308,000.
    expect(screen.getByText("Paid in the month you move: £308,000")).toBeOnTheScreen();
    expect(changes().map(([name]) => name)).not.toContain("Mortgage");
  });

  it("renting: a rent and a deposit, and no tax or mortgage", async () => {
    const { changes, user } = await show(planMoveHomeStates.start);
    await user.press(f("homeWay-rent"));
    await user.type(f("rent"), "1100");
    await user.type(f("deposit"), "1300");
    await user.type(f("costs"), "400");
    await user.type(f("energy"), "90");
    expect(screen.queryByTestId("move-price")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("move-payBy")).not.toBeOnTheScreen();
    // 1,300 + 400 = 1,700.
    expect(screen.getByText("Paid in the month you move: £1,700")).toBeOnTheScreen();
    expect(changes()).toEqual([
      ["Home deposit", 1300, "2027-03"],
      ["Moving costs", 400, "2027-03"],
      ["Rent", 1100, null],
      ["Energy", 90, null],
    ]);
  });

  it("outside the UK takes the tax as typed, with no UK words", async () => {
    const { changes } = await show(planMoveHomeStates.abroad);
    expect(f("tax").props.value).toBe("9,000");
    expect(screen.queryByTestId("move-place")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("move-firstTime")).not.toBeOnTheScreen();
    // 30,000 + 9,000 + 3,000 = 42,000.
    expect(screen.getByText("Paid in the month you move: £42,000")).toBeOnTheScreen();
    expect(changes()).toContainEqual(["Tax on buying the home", 9000, "2027-03"]);
    expect(everyString().join(" ")).not.toMatch(
      /Stamp Duty|[Cc]ouncil tax|HMRC|Scotland|Wales|\bUK\b/,
    );
  });

  it("says Guidance, not advice only where the page has not said it", async () => {
    await show(planMoveHomeStates.buy);
    expect(screen.getByText(`${ZONE.unverifiedBanner} Guidance, not advice.`)).toBeOnTheScreen();
    await screen.unmount();
    await show(planMoveHomeStates.underAResult);
    expect(screen.getByText(ZONE.unverifiedBanner)).toBeOnTheScreen();
    expect(screen.queryByText(/Guidance, not advice/)).not.toBeOnTheScreen();
  });

  it("says what is missing under each field", async () => {
    await show(planMoveHomeStates.wrong);
    for (const problem of [
      "homeWay",
      "price",
      "deposit",
      "place",
      "firstTime",
      "payBy",
      "rate",
      "years",
    ] as const) {
      expect(screen.getByText(PLAN_FORM_PROBLEM[problem])).toBeOnTheScreen();
    }
  });

  it("Hide amounts hides every worked-out figure", async () => {
    await show(planMoveHomeStates.buy, true);
    expect(screen.getByLabelText("Paid in the month you move: Hidden")).toBeOnTheScreen();
    expect(everyString().filter((text) => /£\d/.test(text))).toEqual([]);
  });

  it.each(Object.entries(planMoveHomeStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlanMoveHome {...props} />);
  });
});
