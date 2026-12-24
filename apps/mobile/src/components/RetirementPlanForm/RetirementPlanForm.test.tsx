import { PLAN_DETAILS } from "@flump/copy/retirement";
import { RETIREMENT_PLAN_SAVED } from "@flump/finance-engine/retirement";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Linking, StyleSheet, TextInput } from "react-native";
import { ShowInPage } from "../../navigation/showInPage";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RetirementPlanForm } from "./RetirementPlanForm";
import type { RetirementPlanFormProps } from "./RetirementPlanForm";
import { retirementPlanFormStates } from "./RetirementPlanForm.states";

function renderForm(
  props: Partial<RetirementPlanFormProps> = {},
  scheme: "light" | "dark" = "light",
) {
  const onSave = jest.fn();
  const ui = (extra: Partial<RetirementPlanFormProps> = {}) => (
    <ThemeProvider scheme={scheme}>
      <RetirementPlanForm
        {...retirementPlanFormStates.owner}
        {...props}
        onSave={onSave}
        {...extra}
      />
    </ThemeProvider>
  );
  return { onSave, ui };
}

const formId = (suffix: string) => screen.getByTestId(`retirement-plan-form-${suffix}`);

describe("RetirementPlanForm", () => {
  beforeEach(() => jest.useRealTimers());

  it("inside a section (headed off) leaves the title and description to the section's header", async () => {
    const { ui } = renderForm({ headed: false });
    await render(ui());
    expect(screen.queryByRole("header", { name: PLAN_DETAILS.title })).toBeNull();
    expect(screen.queryByText(PLAN_DETAILS.description)).toBeNull();
    expect(formId("retirement-age").props.value).toBe("65");
  });

  it("seeds every field from the saved plan and opens the GOV.UK State Pension link", async () => {
    const { ui } = renderForm();
    await render(ui());
    expect(screen.getByRole("header", { name: PLAN_DETAILS.title })).toBeOnTheScreen();
    expect(screen.getByText(PLAN_DETAILS.description)).toBeOnTheScreen();
    expect(formId("retirement-age").props.value).toBe("65");
    expect(screen.getByText("How long should your money last?")).toBeOnTheScreen();
    expect(screen.getByText("Until age", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByLabelText("How long should your money last? Until age")).toBe(
      formId("plan-to-age"),
    );
    expect(formId("plan-to-age").props.value).toBe("90");
    expect(formId("typed-target").props.value).toBe("30,000");
    expect(screen.getByText(PLAN_DETAILS.targetNote)).toBeOnTheScreen();
    expect(formId("state-pension-age").props.value).toBe("67");
    expect(formId("sp-forecast").props.value).toBe("");
    expect(formId("sp-years").props.value).toBe("35");
    expect(formId("growth-lower").props.value).toBe("2");
    expect(formId("growth-middle").props.value).toBe("4");
    expect(formId("growth-higher").props.value).toBe("6");
    expect(formId("inflation").props.value).toBe("2.5");

    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: PLAN_DETAILS.statePensionAgeLink }));
    expect(Linking.openURL).toHaveBeenCalledWith(PLAN_DETAILS.statePensionAgeUrl);
  });

  it("runs the four checks in order and stops before saving when one fails", async () => {
    const { onSave, ui } = renderForm();
    await render(ui());
    const user = userEvent.setup();
    const save = () => user.press(formId("save"));

    // 1. Non-whole age / qualifying years.
    await fireEvent.changeText(formId("retirement-age"), "65.5");
    await save();
    expect(formId("alert")).toHaveTextContent(
      "Ages and qualifying years need to be whole numbers.",
    );
    expect(onSave).not.toHaveBeenCalled();

    // 2. Invalid pound amount.
    await fireEvent.changeText(formId("retirement-age"), "65");
    await fireEvent.changeText(formId("typed-target"), "abc");
    await save();
    expect(formId("alert")).toHaveTextContent("Amounts need to be numbers in pounds.");
    expect(onSave).not.toHaveBeenCalled();

    // 3. Plan to age not later than retirement age.
    await fireEvent.changeText(formId("typed-target"), "30000");
    await fireEvent.changeText(formId("plan-to-age"), "65");
    await save();
    expect(formId("alert")).toHaveTextContent(
      "The age your money should last until needs to be later than the retirement age.",
    );
    expect(onSave).not.toHaveBeenCalled();

    // 4. Growth or inflation outside bounds.
    await fireEvent.changeText(formId("plan-to-age"), "90");
    await fireEvent.changeText(formId("inflation"), "-25");
    await save();
    expect(formId("alert")).toHaveTextContent(
      "Growth rates go from 0% to 100% and inflation from -20% to 50%.",
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("spending that changes with age: hidden while off, then checked, removed and saved", async () => {
    const off = renderForm();
    const { unmount } = await render(off.ui());
    expect(screen.queryByTestId("retirement-plan-form-spending-steps")).toBeNull();
    await unmount();

    const { onSave, ui } = renderForm(retirementPlanFormStates.spendingByAge);
    await render(ui());
    const user = userEvent.setup();
    const focus = jest.spyOn(TextInput.prototype, "focus").mockImplementation(() => {});
    await user.press(formId("add-spending-step"));
    expect(screen.queryByTestId("retirement-plan-form-add-spending-step")).toBeNull();
    await fireEvent.changeText(formId("spending-step-3-age"), "80");
    await fireEvent.changeText(formId("spending-step-3-amount"), "18000");
    await user.press(formId("save"));
    expect(formId("alert")).toHaveTextContent(
      "Change 3: enter a later age than the change before it.",
    );
    expect(onSave).not.toHaveBeenCalled();
    const third = within(formId("spending-step-3"));
    expect(third.getByText("Change 3")).toBeTruthy();
    expect(third.getByText("Enter a later age than the change before it.")).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
    await user.press(formId("save"));
    expect(focus).toHaveBeenCalledTimes(2);
    focus.mockRestore();
    await fireEvent.changeText(formId("plan-to-age"), "91");
    expect(screen.queryByTestId("retirement-plan-form-alert")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Remove change 2" }));
    expect(screen.queryByTestId("retirement-plan-form-alert")).toBeNull();
    await user.press(formId("save"));
    expect(onSave.mock.calls[0]?.[0].spendingSteps).toEqual([
      { fromAge: 75, yearlyAmount: 24_000 },
      { fromAge: 80, yearlyAmount: 18_000 },
    ]);
  });

  it("final salary pensions: hidden while off, then added, checked, removed and saved", async () => {
    const off = renderForm();
    const { unmount } = await render(off.ui());
    expect(screen.queryByTestId("retirement-plan-form-final-salary")).toBeNull();
    await unmount();

    const { onSave, ui } = renderForm(retirementPlanFormStates.finalSalary);
    await render(ui());
    const user = userEvent.setup();
    await user.press(formId("add-final-salary"));
    expect(screen.queryByTestId("retirement-plan-form-add-final-salary")).toBeNull();
    await fireEvent.changeText(formId("final-salary-3-amount"), "5000");
    await fireEvent.changeText(formId("final-salary-3-age"), "65");
    await user.press(formId("save"));
    expect(formId("alert")).toHaveTextContent(
      "Pension 3: choose whether it goes up with prices once it is paid.",
    );
    const third = within(formId("final-salary-3"));
    expect(third.getByText("Pension 3")).toBeTruthy();
    expect(third.getByText("Choose whether it goes up with prices once it is paid.")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
    await user.press(formId("final-salary-3-once-paid-level"));
    await user.press(formId("final-salary-3-from-pay"));
    await user.press(screen.getByRole("button", { name: "Remove pension 2" }));
    await user.press(formId("save"));
    expect(onSave.mock.calls[0]?.[0].finalSalaryPensions).toEqual([
      { fromAge: 67, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: false },
      { fromAge: 65, yearlyAmount: 5000, risesWithPrices: false, paidFromSalary: true },
    ]);
  });

  it("submits the engine body with rates divided by 100 and negative inflation allowed", async () => {
    const { onSave, ui } = renderForm();
    await render(ui());
    await fireEvent.changeText(formId("plan-to-age"), "95");
    await fireEvent.changeText(formId("inflation"), "-2");
    await userEvent.setup().press(formId("save"));

    expect(onSave).toHaveBeenCalledTimes(1);
    const body = onSave.mock.calls[0]?.[0];
    expect(body).toEqual({
      retirementAge: 65,
      planToAge: 95,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: null,
      statePensionQualifyingYears: 35,
      growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 },
      inflationRate: -0.02,
      excludedAccountIds: [],
      target: { kind: "typed", yearlyAmount: 30_000 },
    });
    expect(body).not.toHaveProperty("housingOverride");
    expect(body).not.toHaveProperty("cashSavingsNominalRate");
    expect(body).not.toHaveProperty("realRentGrowthRate");
  });

  it("normalises unicode minus and spaced pounds before passing values to the engine", async () => {
    const { onSave, ui } = renderForm();
    await render(ui());
    await fireEvent.changeText(formId("inflation"), "\u22122");
    await fireEvent.changeText(formId("typed-target"), "30 000");
    await userEvent.setup().press(formId("save"));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        inflationRate: -0.02,
        target: { kind: "typed", yearlyAmount: 30_000 },
      }),
      false,
    );
  });

  it("ignores a second press while a save is running until it finishes", async () => {
    let finishSave: (() => void) | undefined;
    const onSave = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    await render(
      <ThemeProvider scheme="light">
        <RetirementPlanForm {...retirementPlanFormStates.owner} onSave={onSave} />
      </ThemeProvider>,
    );

    // `saving` stays false here, so the second press exercises the synchronous ref guard directly.
    await fireEvent.press(formId("save"));
    await fireEvent.press(formId("save"));
    expect(onSave).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishSave?.();
    });
    await fireEvent.press(formId("save"));
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it("shows joint budget lines at the person's share and keeps saved 'changes' status untouched", async () => {
    const { onSave, ui } = renderForm(retirementPlanFormStates.budgetTarget);
    await render(ui());
    const user = userEvent.setup();
    expect(
      screen.getByTestId(
        "retirement-plan-form-budget-line-amount-11111111-1111-4111-8111-111111111111",
      ),
    ).toHaveTextContent("£300 / monthly, your 50% share");
    // Toggle line 1 from Stops back to Continues; leave line 2 ("changes") untouched.
    const line1Group = formId("budget-line-status-11111111-1111-4111-8111-111111111111");
    await user.press(within(line1Group).getByRole("radio", { name: PLAN_DETAILS.continues }));
    await user.press(formId("save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        target: {
          kind: "budget",
          lineSettings: [
            { budgetEntryId: "11111111-1111-4111-8111-111111111111", status: "continues" },
            {
              budgetEntryId: "22222222-2222-4222-8222-222222222222",
              status: { kind: "changes", monthlyAmount: 100 },
            },
          ],
        },
      }),
      false,
    );
  });

  it("a line that ends by the year they retire says it stops, with nothing to choose", async () => {
    const state = retirementPlanFormStates.budgetTarget;
    const { ui } = renderForm({
      ...state,
      budgetLines: state.budgetLines.map((row, index) =>
        index === 0 ? { ...row, line: { ...row.line, endsByRetirement: true } } : row,
      ),
    });
    await render(ui());
    expect(screen.getByText(PLAN_DETAILS.endsByRetirement)).toBeOnTheScreen();
    expect(
      screen.queryByTestId(
        "retirement-plan-form-budget-line-status-11111111-1111-4111-8111-111111111111",
      ),
    ).toBeNull();
  });

  it("opens the accounts drawer and toggles counted accounts into excludedAccountIds", async () => {
    const { onSave, ui } = renderForm();
    await render(ui());
    const user = userEvent.setup();
    expect(screen.queryByTestId("retirement-plan-form-account-pension")).toBeNull();
    await user.press(formId("accounts-toggle"));
    const pensionSwitch = formId("account-pension");
    expect(pensionSwitch.props.accessibilityState.checked).toBe(true);
    await user.press(pensionSwitch);
    await user.press(formId("save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        excludedAccountIds: ["pension"],
      }),
      false,
    );
  });

  it("shows the empty budget and empty accounts lines when none exist", async () => {
    const { ui } = renderForm(retirementPlanFormStates.emptyBudgetAndAccounts);
    await render(ui());
    expect(screen.getByText(PLAN_DETAILS.noBudgetLines)).toBeOnTheScreen();
    await userEvent.setup().press(formId("accounts-toggle"));
    expect(screen.getByText(PLAN_DETAILS.noAccounts)).toBeOnTheScreen();
  });

  it("brings the answer to a save, and the button under it, into view each time one arrives", async () => {
    const { ui } = renderForm();
    const show = jest.fn();
    const page = (props: Partial<RetirementPlanFormProps>) => (
      <ShowInPage.Provider value={show}>{ui(props)}</ShowInPage.Provider>
    );
    const view = await render(page({}));
    expect(show).not.toHaveBeenCalled();
    await view.rerender(page({ saveSuccess: RETIREMENT_PLAN_SAVED }));
    expect(show).toHaveBeenCalledTimes(1);
    expect(within(formId("answer")).getByTestId("retirement-plan-form-status")).toBeOnTheScreen();
    expect(within(formId("answer")).getByTestId("retirement-plan-form-save")).toBeOnTheScreen();
    await view.rerender(page({ saving: true }));
    await view.rerender(page({ saveError: PLAN_DETAILS.saveFailed }));
    expect(show).toHaveBeenCalledTimes(2);
    await fireEvent.changeText(formId("retirement-age"), "66");
    expect(show).toHaveBeenCalledTimes(2);
  });

  it("shows saveSuccess and clears it once a field changes; shows saveError and saving state", async () => {
    const { onSave, ui } = renderForm({ saveSuccess: RETIREMENT_PLAN_SAVED });
    const view = await render(ui());
    expect(formId("status")).toHaveTextContent(RETIREMENT_PLAN_SAVED);
    await fireEvent.changeText(formId("retirement-age"), "66");
    expect(screen.queryByTestId("retirement-plan-form-status")).toBeNull();

    await view.rerender(ui({ saving: true, saveSuccess: null }));
    expect(formId("save").props.accessibilityState.busy).toBe(true);
    expect(formId("save").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(PLAN_DETAILS.saving)).toBeOnTheScreen();
    await fireEvent.press(formId("save"));
    expect(onSave).not.toHaveBeenCalled();

    await view.rerender(ui({ saving: false, saveError: PLAN_DETAILS.conflict }));
    expect(formId("alert")).toHaveTextContent(PLAN_DETAILS.conflict);
  });

  it("keeps 48x48 touch targets on buttons, target radios and account switches", async () => {
    const { ui } = renderForm();
    await render(ui());
    expect(StyleSheet.flatten(formId("save").props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(
      StyleSheet.flatten(formId("target-mode-typed").props.style).minHeight,
    ).toBeGreaterThanOrEqual(48);
    await userEvent.setup().press(formId("accounts-toggle"));
    expect(
      StyleSheet.flatten(formId("account-pension").props.style).minHeight,
    ).toBeGreaterThanOrEqual(48);
  });

  it("offline on a phone that keeps changes: one line says Save plan keeps the change here; online none", async () => {
    const { ui } = renderForm(retirementPlanFormStates.savesLater);
    await render(ui());
    expect(screen.getByTestId("retirement-plan-form-later")).toHaveTextContent(
      "You are offline. Saving keeps this change on your phone and sends it when you reconnect.",
    );
    await screen.unmount();
    await render(renderForm(retirementPlanFormStates.owner).ui());
    expect(screen.queryByTestId("retirement-plan-form-later")).toBeNull();
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("draws in semantic colours in %s", async (scheme, tokens) => {
    const { ui } = renderForm(retirementPlanFormStates.saveError, scheme);
    const view = await render(ui());
    const text = JSON.stringify(view.toJSON());
    expect(text).toContain(tokens.colors["text.primary"]);
    expect(text).toContain(tokens.colors["status.danger.text"]);
  });

  it.each(Object.entries(retirementPlanFormStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<RetirementPlanForm {...props} />);
    },
  );
});
