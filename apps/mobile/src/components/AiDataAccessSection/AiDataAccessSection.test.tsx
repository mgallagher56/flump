import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { CountryContext } from "../../country/ukRules";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiDataAccessSection } from "./AiDataAccessSection";
import type { AiDataAccessSectionProps } from "./AiDataAccessSection";
import { aiDataAccessSectionStates } from "./AiDataAccessSection.states";

const renderSection = async (props: AiDataAccessSectionProps) =>
  render(
    <ThemeProvider scheme="light">
      <AiDataAccessSection {...props} />
    </ThemeProvider>,
  );

const switchNamed = (name: string) => screen.getByRole("switch", { name: new RegExp(`^${name}`) });
const isOn = (name: string) => switchNamed(name).props.accessibilityState?.checked === true;
const saveButton = () => screen.getByTestId("ai-data-access-save");
const lastAlertButtons = () => jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];

describe("AiDataAccessSection", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("lists every set with its name and one line, all off by default, and nothing to save", async () => {
    await renderSection(aiDataAccessSectionStates.nothingShared);
    expect(screen.getByText("What AI can use")).toBeOnTheScreen();
    expect(screen.getByText("Debt details")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Interest rates and minimum payments. Balances and payoff dates also need Accounts and net worth.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("switch")).toHaveLength(9);
    expect(isOn("Budget")).toBe(false);
    expect(isOn("Show names and details")).toBe(false);
    expect(saveButton().props.accessibilityState?.disabled).toBe(true);
  });

  it("names the tax code in the UK and not outside it", async () => {
    const line = "Your income, tax code and other details from your profile.";
    await renderSection(aiDataAccessSectionStates.nothingShared);
    expect(screen.getByText(line)).toBeOnTheScreen();
    await screen.unmount();
    await render(
      <CountryContext.Provider value="IE">
        <ThemeProvider scheme="light">
          <AiDataAccessSection {...aiDataAccessSectionStates.nothingShared} />
        </ThemeProvider>
      </CountryContext.Provider>,
    );
    expect(screen.getByText("Your income and other details from your profile.")).toBeOnTheScreen();
    expect(screen.queryByText(line)).toBeNull();
  });

  it("saves the whole choice in settings order and says so", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const onSaved = jest.fn();
    await renderSection({ ...aiDataAccessSectionStates.nothingShared, onSave, onSaved });
    const user = userEvent.setup();
    await user.press(switchNamed("Work log and invoices"));
    await user.press(switchNamed("Accounts and net worth"));
    await user.press(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({
      dataSets: ["accounts", "workLog"],
      showPersonalDetails: false,
    });
  });

  it("keeps a saved choice for a set not offered", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderSection({ ...aiDataAccessSectionStates.areasClosed, onSave });
    expect(screen.queryByTestId("ai-data-set-debt")).toBeNull();
    const user = userEvent.setup();
    await user.press(switchNamed("Income and profile details"));
    await user.press(saveButton());
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        dataSets: ["debt", "profile"],
        showPersonalDetails: false,
      }),
    );
  });

  it("asks before showing names and details, and keeps them hidden on Keep them hidden", async () => {
    await renderSection(aiDataAccessSectionStates.nothingShared);
    const user = userEvent.setup();
    await user.press(switchNamed("Show names and details"));
    expect(Alert.alert).toHaveBeenCalledWith(
      "Show names and details to AI?",
      "AI will see account and provider names, budget and record names, work descriptions, client names and what each savings goal is for.\n\nThis never shares client email or postal addresses, your notes or your receipts.",
      expect.any(Array),
      expect.objectContaining({ cancelable: true }),
    );
    expect(lastAlertButtons().map((b) => b.text)).toEqual([
      "Keep them hidden",
      "Show names and details",
    ]);
    expect(isOn("Show names and details")).toBe(false);
    await act(async () => {
      lastAlertButtons()
        .find((b) => b.text === "Keep them hidden")
        ?.onPress?.();
    });
    expect(isOn("Show names and details")).toBe(false);
    expect(saveButton().props.accessibilityState?.disabled).toBe(true);
  });

  it("shows names and details once confirmed, and saves that", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderSection({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Show names and details"));
    await act(async () => {
      lastAlertButtons()
        .find((b) => b.text === "Show names and details")
        ?.onPress?.();
    });
    expect(isOn("Show names and details")).toBe(true);
    await user.press(saveButton());
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ dataSets: [], showPersonalDetails: true }),
    );
  });

  it("turns names and details off with no confirm", async () => {
    await renderSection(aiDataAccessSectionStates.someShared);
    expect(isOn("Show names and details")).toBe(true);
    await userEvent.setup().press(switchNamed("Show names and details"));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(isOn("Show names and details")).toBe(false);
  });

  it("says when the choices changed somewhere else, and offers Reload", async () => {
    const onReload = jest.fn();
    const onSave = jest
      .fn()
      .mockRejectedValue(new Error("These settings changed somewhere else. Reload to see them."));
    await renderSection({ ...aiDataAccessSectionStates.nothingShared, onSave, onReload });
    const user = userEvent.setup();
    await user.press(switchNamed("Budget"));
    await user.press(saveButton());
    expect(
      await screen.findByText("These settings changed somewhere else. Reload to see them."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId("ai-data-access-reload"));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("shows a fixed line for any other failed save, with no Reload", async () => {
    const onSave = jest.fn().mockRejectedValue(new Error("internal"));
    await renderSection({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Budget"));
    await user.press(saveButton());
    expect(
      await screen.findByText("Your choices could not be saved. Try again in a moment."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("ai-data-access-reload")).toBeNull();
  });

  it("says it is loading, and offers Try again when the read failed", async () => {
    const { rerender } = await renderSection(aiDataAccessSectionStates.loading);
    expect(screen.getByText("Loading what AI can use")).toBeOnTheScreen();
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    const onReload = jest.fn();
    await rerender(
      <ThemeProvider scheme="light">
        <AiDataAccessSection {...aiDataAccessSectionStates.loadFailed} onReload={onReload} />
      </ThemeProvider>,
    );
    expect(
      screen.getByText("We could not load what AI can use. Try again in a moment."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("ai-data-access-retry"));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});
