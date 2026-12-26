import { act, render, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { useState } from "react";
import { Alert } from "react-native";
import { CountryContext } from "../../country/ukRules";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiDataAccessSection } from "./AiDataAccessSection";
import type { AiDataAccessSectionProps } from "./AiDataAccessSection";
import { aiDataAccessSectionStates } from "./AiDataAccessSection.states";

/** Holds what is saved, as the screen's hook does: a save that goes through becomes the saved choice. */
function SavingSection({ access, onSave, ...props }: AiDataAccessSectionProps) {
  const [saved, setSaved] = useState(access);
  return (
    <AiDataAccessSection
      {...props}
      access={saved}
      onSave={async (choice) => {
        await onSave(choice);
        setSaved((prev) => ({
          dataSets: [...choice.dataSets],
          showPersonalDetails: choice.showPersonalDetails,
          version: (prev?.version ?? 0) + 1,
          updatedAt: null,
        }));
      }}
    />
  );
}

const renderSection = async (props: AiDataAccessSectionProps) =>
  render(
    <ThemeProvider scheme="light">
      <SavingSection {...props} />
    </ThemeProvider>,
  );

const openDetail = () => userEvent.setup().press(screen.getByTestId("ai-access-choose"));

/** The section with its detail sheet open, where each set has its switch. */
const renderDetail = async (props: AiDataAccessSectionProps) => {
  const view = await renderSection(props);
  await openDetail();
  return view;
};

const switchNamed = (name: string) => screen.getByRole("switch", { name: new RegExp(`^${name}`) });
const isOn = (name: string) => switchNamed(name).props.accessibilityState?.checked === true;
const lastAlertButtons = () => jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];

describe("AiDataAccessSection", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("lists every set with its name and one line, all off by default", async () => {
    await renderDetail(aiDataAccessSectionStates.nothingShared);
    expect(screen.getByText("Debt details")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Interest rates and minimum payments. Balances and payoff dates also need Accounts and net worth.",
      ),
    ).toBeOnTheScreen();
    // Nine sets, names and details, and the one switch behind the sheet.
    expect(screen.getAllByRole("switch")).toHaveLength(11);
    expect(isOn("Budget")).toBe(false);
    expect(isOn("Show names and details")).toBe(false);
  });

  it("names the tax code in the UK and not outside it", async () => {
    const line =
      "Your income, tax code and other details from your profile. From 12 January 2027, your past pay too.";
    await renderDetail(aiDataAccessSectionStates.nothingShared);
    expect(screen.getByText(line)).toBeOnTheScreen();
    await screen.unmount();
    await render(
      <CountryContext.Provider value="IE">
        <ThemeProvider scheme="light">
          <AiDataAccessSection {...aiDataAccessSectionStates.nothingShared} />
        </ThemeProvider>
      </CountryContext.Provider>,
    );
    await openDetail();
    expect(
      screen.getByText(
        "Your income and other details from your profile. From 12 January 2027, your past pay too.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(line)).toBeNull();
  });

  it("turns everything offered on with one switch, names hidden, and says what is shared", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderSection({
      ...aiDataAccessSectionStates.nothingShared,
      offeredSets: ["accounts", "budget"],
      onSave,
    });
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(isOn("Let AI use my Flump data")).toBe(false);
    await userEvent.setup().press(switchNamed("Let AI use my Flump data"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        dataSets: ["accounts", "budget"],
        showPersonalDetails: false,
      }),
    );
    expect(
      screen.getByText("AI can use: Accounts and net worth, Budget. Names and details are hidden."),
    ).toBeOnTheScreen();
  });

  it("turns everything off with one switch, and back on to no more than was shared", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderSection({ ...aiDataAccessSectionStates.someShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Let AI use my Flump data"));
    await waitFor(() => expect(isOn("Let AI use my Flump data")).toBe(false));
    expect(
      screen.getByText(/^Turning it on shares: Accounts and net worth, Budget, /),
    ).toBeOnTheScreen();
    expect(onSave).toHaveBeenLastCalledWith({ dataSets: [], showPersonalDetails: false });
    await user.press(switchNamed("Let AI use my Flump data"));
    await waitFor(() =>
      expect(onSave).toHaveBeenLastCalledWith({
        dataSets: ["accounts", "budget", "workLog"],
        showPersonalDetails: false,
      }),
    );
  });

  it("shares no more than before when the last set was turned off in the detail", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderDetail({
      ...aiDataAccessSectionStates.someShared,
      access: { dataSets: ["budget"], showPersonalDetails: false, version: 1, updatedAt: null },
      onSave,
    });
    const user = userEvent.setup();
    await user.press(switchNamed("Budget"));
    await waitFor(() => expect(isOn("Budget")).toBe(false));
    await user.press(screen.getByTestId("ai-access-choose-done"));
    expect(screen.getByText(/^Turning it on shares: Budget\. /)).toBeOnTheScreen();
    await user.press(switchNamed("Let AI use my Flump data"));
    await waitFor(() =>
      expect(onSave).toHaveBeenLastCalledWith({ dataSets: ["budget"], showPersonalDetails: false }),
    );
  });

  it("sends one save at a time, then only the latest choice", async () => {
    const first = Promise.withResolvers<void>();
    const onSave = jest
      .fn<
        ReturnType<AiDataAccessSectionProps["onSave"]>,
        Parameters<AiDataAccessSectionProps["onSave"]>
      >()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(undefined);
    await renderDetail({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Budget"));
    await user.press(switchNamed("Debt details"));
    await user.press(switchNamed("Accounts and net worth"));
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => first.resolve());
    // Said in the sheet, not under it.
    await waitFor(() => expect(screen.getByTestId("ai-access-saved-toast")).toBeOnTheScreen());
    expect(screen.queryByTestId("ai-access-saved")).toBeNull();
    expect(onSave.mock.calls.map(([choice]) => choice.dataSets)).toEqual([
      ["budget"],
      ["accounts", "budget", "debt"],
    ]);
  });

  it("says Saved under the one switch, and not once a later save fails", async () => {
    const onSave = jest
      .fn<
        ReturnType<AiDataAccessSectionProps["onSave"]>,
        Parameters<AiDataAccessSectionProps["onSave"]>
      >()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(new Error("offline"));
    await renderSection({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Let AI use my Flump data"));
    await waitFor(() => expect(screen.getByTestId("ai-access-saved")).toBeOnTheScreen());
    await user.press(switchNamed("Let AI use my Flump data"));
    await waitFor(() => expect(screen.getByTestId("ai-data-access-error")).toBeOnTheScreen());
    expect(screen.queryByTestId("ai-access-saved")).toBeNull();
  });

  it("keeps Done above the switches, out of the part that scrolls", async () => {
    await renderDetail(aiDataAccessSectionStates.nothingShared);
    expect(
      within(screen.getByTestId("ai-access-choose-page-header")).getByTestId(
        "ai-access-choose-done",
      ),
    ).toBeOnTheScreen();
  });

  it("saves each switch as it is turned, with the whole choice in settings order", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderDetail({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Work log and invoices"));
    await waitFor(() => expect(screen.getByTestId("ai-access-saved-toast")).toBeOnTheScreen());
    // Nothing typed can be lost, so the sheet still follows a pull.
    expect(screen.getByTestId("ai-access-choose-sheet")).toHaveProp("allowSwipeDismissal", true);
    await user.press(switchNamed("Accounts and net worth"));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave).toHaveBeenLastCalledWith({
      dataSets: ["accounts", "workLog"],
      showPersonalDetails: false,
    });
  });

  it("lists a set that is on when its area has closed, so it can be turned off", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderDetail({ ...aiDataAccessSectionStates.areasClosed, onSave });
    expect(isOn("Debt details")).toBe(true);
    const user = userEvent.setup();
    await user.press(switchNamed("Income and profile details"));
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        dataSets: ["debt", "profile"],
        showPersonalDetails: false,
      }),
    );
    await user.press(switchNamed("Debt details"));
    await waitFor(() => expect(screen.queryByTestId("ai-data-set-debt")).toBeNull());
  });

  it("asks before showing names and details, and keeps them hidden on Keep them hidden", async () => {
    await renderDetail(aiDataAccessSectionStates.nothingShared);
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
  });

  it("shows names and details once confirmed, and saves that", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    await renderDetail({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Show names and details"));
    await act(async () => {
      lastAlertButtons()
        .find((b) => b.text === "Show names and details")
        ?.onPress?.();
    });
    expect(isOn("Show names and details")).toBe(true);
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ dataSets: [], showPersonalDetails: true }),
    );
  });

  it("turns names and details off with no confirm", async () => {
    await renderDetail(aiDataAccessSectionStates.someShared);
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
    await renderDetail({ ...aiDataAccessSectionStates.nothingShared, onSave, onReload });
    const user = userEvent.setup();
    await user.press(switchNamed("Budget"));
    expect(
      await screen.findByText("These settings changed somewhere else. Reload to see them."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId("ai-data-access-reload"));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("shows a fixed line for any other failed save, with no Reload", async () => {
    const onSave = jest.fn().mockRejectedValue(new Error("internal"));
    await renderDetail({ ...aiDataAccessSectionStates.nothingShared, onSave });
    const user = userEvent.setup();
    await user.press(switchNamed("Budget"));
    expect(
      await screen.findByText("Your choices could not be saved. Try again in a moment."),
    ).toBeOnTheScreen();
    expect(isOn("Budget")).toBe(false);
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
