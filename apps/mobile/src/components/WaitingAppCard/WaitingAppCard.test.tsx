import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { WaitingAppCard } from "./WaitingAppCard";
import type { WaitingAppCardProps } from "./WaitingAppCard";
import { waitingAppCardStates } from "./WaitingAppCard.states";

const draw = (props: WaitingAppCardProps) =>
  render(
    <ThemeProvider scheme="light">
      <WaitingAppCard {...props} />
    </ThemeProvider>,
  );

describe("WaitingAppCard", () => {
  beforeEach(() => jest.useRealTimers());

  it("names the one app that waits, and opens Connect AI", async () => {
    const onOpen = jest.fn();
    await draw({ ...waitingAppCardStates.one, onOpen });
    expect(
      screen.getByText("Claude is waiting for your approval. It can read nothing until then."),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Review in Connect AI" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("counts only the apps that wait", async () => {
    await draw(waitingAppCardStates.many);
    expect(
      screen.getByText(
        "2 AI apps are waiting for your approval. They can read nothing until then.",
      ),
    ).toBeOnTheScreen();
  });

  it.each([
    ["while the list loads", null],
    ["when no app waits", [{ clientName: "Claude", status: "approved" as const }]],
  ])("shows nothing %s", async (_name, apps) => {
    await draw({ apps, onOpen: () => {} });
    expect(screen.queryByTestId("waiting-app")).toBeNull();
  });

  it.each(Object.entries(waitingAppCardStates))("holds at 200%% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<WaitingAppCard {...props} />);
  });
});
