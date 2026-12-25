import { ZONE } from "@flump/copy/pay";
import { PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_SELF_EMPLOYED } from "@flump/copy/planAChangeForms";
import { selfEmployedChanges } from "@flump/finance-engine/plans";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { everyString } from "../../testing/everyString";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlanSelfEmployed } from "./PlanSelfEmployed";
import type { PlanSelfEmployedProps } from "./PlanSelfEmployed";
import { planSelfEmployedStates } from "./PlanSelfEmployed.states";

const f = (name: string) => screen.getByTestId(`work-${name}`);

function Held({ onDraft, ...props }: PlanSelfEmployedProps) {
  const [draft, setDraft] = useState(props.draft);
  return (
    <PlanSelfEmployed
      {...props}
      draft={draft}
      onDraft={(next) => {
        onDraft(next);
        setDraft(next);
      }}
    />
  );
}

async function show(props: PlanSelfEmployedProps, hidden = false) {
  const held = { draft: props.draft };
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <Held
          {...props}
          onDraft={(draft) => {
            held.draft = draft;
          }}
        />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
  const changes = () =>
    selfEmployedChanges(held.draft, "2027-01", "2028-12", () => "id", PLAN_LINE_WORDS)?.map(
      (change) =>
        change.kind === "add"
          ? [change.name, change.amount, change.startMonth, change.endMonth]
          : [change.lineName, change.kind],
    );
  return { changes, user: userEvent.setup() };
}

describe("PlanSelfEmployed", () => {
  it("starts with nothing picked, ticked or worked out", async () => {
    await show(planSelfEmployedStates.start);
    expect(screen.queryByRole("radio", { checked: true })).not.toBeOnTheScreen();
    expect(screen.queryByRole("checkbox", { checked: true })).not.toBeOnTheScreen();
    expect(screen.queryByText(/£\d/)).not.toBeOnTheScreen();
    expect(screen.getByText(PLAN_SELF_EMPLOYED.keeps)).toBeOnTheScreen();
  });

  it("shows the tax, what to set aside and when the tax leaves", async () => {
    const { changes, user } = await show(planSelfEmployedStates.worked);
    // 2026/27: 4,686 - 2,886 = 1,800, over 3 months is 600. 2027/28: 6,091.80, over 12 is 507.65.
    expect(within(f("self-employed-2026-tax")).getByText("£1,800")).toBeOnTheScreen();
    expect(within(f("self-employed-2026-setAside")).getByText("£600")).toBeOnTheScreen();
    expect(within(f("self-employed-2027-tax")).getByText("£6,092")).toBeOnTheScreen();
    expect(screen.getByText("£2,700 in January 2028")).toBeOnTheScreen();
    expect(screen.getByText("Illustration")).toBeOnTheScreen();
    expect(screen.getByText("Every year uses the 2026/27 rates.")).toBeOnTheScreen();
    expect(screen.getByText(PLAN_SELF_EMPLOYED.leftOut)).toBeOnTheScreen();
    expect(changes()).toEqual([
      ["Take-home pay", "stop"],
      ["New work", 3000, "2027-01", null],
      ["Self Assessment tax", 2700, "2028-01", "2028-01"],
      ["Self Assessment tax", 900, "2028-07", "2028-07"],
    ]);
    await user.type(f("taxTaken"), "3514.50");
    // 4,686 - 3,514.50 = 1,171.50, and half again is 1,757.25.
    expect(changes()).toContainEqual(["Self Assessment tax", 1757.25, "2028-01", "2028-01"]);
  });

  it("gives the first 12 months a field each", async () => {
    const { changes, user } = await show(planSelfEmployedStates.months);
    expect(screen.getByLabelText("February 2027 (optional)")).toBeOnTheScreen();
    expect(screen.getByLabelText("January 2028 (optional)")).toBeOnTheScreen();
    expect(screen.queryByLabelText("February 2028 (optional)")).not.toBeOnTheScreen();
    await user.type(f("profitMonth2"), "800");
    await user.type(f("profitAfter"), "500");
    await user.type(f("jobFirst"), "0");
    await user.type(f("jobLater"), "0");
    expect(changes()).toEqual([
      ["New work", 800, "2027-03", "2027-03"],
      ["New work", 500, "2028-02", null],
    ]);
  });

  it("shows no figure or field where the rates are not published", async () => {
    await show(planSelfEmployedStates.notPublished);
    expect(screen.getByText(/^Scottish Income Tax rates for 2027\/28/)).toBeOnTheScreen();
    expect(screen.queryByTestId("work-jobFirst")).not.toBeOnTheScreen();
  });

  it("says Guidance, not advice only where the page has not said it", async () => {
    await show(planSelfEmployedStates.worked);
    expect(screen.getByText(`${ZONE.unverifiedBanner} Guidance, not advice.`)).toBeOnTheScreen();
    await screen.unmount();
    await show(planSelfEmployedStates.underAResult);
    expect(screen.getByText(ZONE.unverifiedBanner)).toBeOnTheScreen();
    expect(screen.queryByText(/Guidance, not advice/)).not.toBeOnTheScreen();
  });

  it("says what is missing under each field", async () => {
    await show(planSelfEmployedStates.wrong);
    for (const problem of ["from", "profitBy", "profitMonths", "taxTaken"] as const) {
      expect(screen.getAllByText(PLAN_FORM_PROBLEM[problem]).length).toBeGreaterThan(0);
    }
  });

  it("Hide amounts hides every worked-out figure", async () => {
    await show(planSelfEmployedStates.worked, true);
    expect(everyString().filter((text) => /£[1-9]/.test(text))).toEqual([]);
  });

  it.each(Object.entries(planSelfEmployedStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<PlanSelfEmployed {...props} />);
    },
  );
});
