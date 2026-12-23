import { act, render, screen, userEvent } from "@testing-library/react-native";
import { SessionProvider } from "../../auth/SessionProvider";
import { fakeApp } from "../../testing/fakeAppSession";
import { fakeWidgetFigures } from "../../testing/fakeWidgetFigures";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import type { WidgetChoices, WidgetMoney } from "../../widgets/figureContent";
import { SettingsWidgets } from "./SettingsWidgets";

const MONEY: WidgetMoney = {
  figures: {
    breathingRoom: { label: "Breathing room", value: "About 4.5 months" },
    netWorth: { label: "Net worth", value: "£40,000" },
    leftOver: { label: "Short each month", value: "£307" },
    owed: "none",
  },
  goals: [
    { id: "g1", name: "Lisbon", saved: "£3,200", target: "£5,000", percent: 64 },
    { id: "g2", name: "Laptop", saved: "£100", target: null, percent: null },
  ],
  timer: { time: "2:10 PM", day: "22 Dec", client: "Acme" },
  updated: { figures: "22 Dec", goals: "22 Dec", timer: "22 Dec" },
};

async function show(choices: Partial<WidgetChoices>, hide = "off") {
  const widgets = await fakeWidgetFigures(choices, hide);
  widgets.figures.setDay({
    nextCheckIn: "1 January",
    actions: ["logWork", "addExpense", "checkIn"],
  });
  widgets.figures.setMoney(MONEY);
  const { app } = fakeApp({ status: "signedIn" }, { widgetFigures: widgets.figures });
  await render(
    <SessionProvider app={app}>
      <ThemeProvider scheme="light">
        <SettingsWidgets />
      </ThemeProvider>
    </SessionProvider>,
  );
  const user = userEvent.setup();
  const pick = async (field: string, option: string) => {
    await user.press(screen.getByTestId(field));
    await user.press(screen.getByTestId(`${field}-option-${option}`));
  };
  return { ...widgets, user, pick };
}

describe("SettingsWidgets (F4)", () => {
  it("off at first: one switch, saying who can read a widget, and no choices", async () => {
    await show({});
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(
      screen.getByText(
        /outside Flump's encrypted storage, and they may be in your phone's backups/,
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("widget-overview")).toBeNull();
  });

  it("names stay off until their own switch, and each choice reaches the widget", async () => {
    const { user, pick, shown } = await show({ figures: true });
    expect(screen.getByTestId("widget-goal-name")).not.toBeChecked();
    expect(screen.getByTestId("widget-client-name")).not.toBeChecked();
    await pick("widget-pick-goal", "g2");
    expect(shown.get("savingsGoal")).toMatchObject({ title: "Savings goal", value: "£100" });
    await user.press(screen.getByTestId("widget-goal-name"));
    expect(shown.get("savingsGoal")?.title).toBe("Laptop");
    await user.press(screen.getByTestId("widget-client-name"));
    expect(shown.get("workTimer")?.foot).toBe("Acme, from 22 Dec");
  });

  it("Overview takes two different figures and two different buttons", async () => {
    const { user, pick, shown } = await show({ figures: true });
    await user.press(screen.getByTestId("widget-pick-overviewMain"));
    expect(screen.queryByTestId("widget-pick-overviewMain-option-breathingRoom")).toBeNull();
    await user.press(screen.getByTestId("widget-pick-overviewMain-option-leftOver"));
    expect(shown.get("overview")).toMatchObject({ title: "Short each month", value: "£307" });
    await pick("widget-pick-first-button", "checkIn");
    expect(shown.get("overview")?.actions.map(({ key }) => key)).toEqual(["checkIn", "addExpense"]);
  });

  it("while hidden it says why, and shows no figure", async () => {
    const { hideAmounts } = await show({ figures: true });
    expect(screen.getByTestId("widget-oneFigure-preview").props.accessibilityLabel).toEqual(
      expect.stringContaining("About 4.5 months"),
    );
    await act(async () => hideAmounts.set("on"));
    expect(screen.getByTestId("widget-hidden-rule")).toHaveTextContent(
      /App lock or Hide amounts is on/,
    );
    expect(screen.getByTestId("widget-oneFigure-preview").props.accessibilityLabel).toEqual(
      expect.stringContaining("Hidden"),
    );
    expect(screen.queryByText(/£/)).toBeNull();
  });
});
