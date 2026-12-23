import { render, screen, userEvent } from "@testing-library/react-native";
import { LISBON_COSTS, PRIYA, SAM, SHARED_LISBON, TOM } from "../../data/splitCostsTestData";
import { focusScreenReader } from "../../device/focusScreenReader";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SharedGroupDetails } from "./SharedGroupDetails";
import type { SharedGroupDetailsProps } from "./SharedGroupDetails";
import { sharedGroupDetailsStates as states } from "./SharedGroupDetails.states";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const page = (props: SharedGroupDetailsProps) => (
  <ThemeProvider scheme="light">
    <SharedGroupDetails {...props} />
  </ThemeProvider>
);

describe("SharedGroupDetails", () => {
  beforeEach(() => jest.mocked(focusScreenReader).mockClear());

  // By hand (splitCostsTestData): Sam is owed 35.00, Priya owes 5.00 and Tom owes 30.00 of 140.00.
  it("with no name chosen, shows everybody's figures and asks which one the reader is", async () => {
    const onChoose = jest.fn();
    await render(page({ ...states.pickAName, onChoose }));
    expect(screen.getByRole("header", { name: "Lisbon" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Priya pays Sam, £5.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tom pays Sam, £30.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Sam, Is owed £35.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tom, Owes £30.00")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Dinner, 19 Dec 2026, paid by Priya, paid as €58.00, £50.00"),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("shared-group-balance")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Tom" }));
    expect(onChoose).toHaveBeenCalledWith(TOM);
    expect(focusScreenReader).not.toHaveBeenCalled();
  });

  it("as Tom, says where Tom stands and which costs Tom is in", async () => {
    const onChoose = jest.fn();
    await render(page({ ...states.pickAName, me: TOM, onChoose }));
    expect(screen.getByText("You are looking at this as Tom.")).toBeOnTheScreen();
    expect(screen.getByTestId("shared-group-balance")).toHaveTextContent(/You owe.*£30\.00/);
    expect(screen.getByLabelText("You pay Sam, £30.00")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Flat, 18 Dec 2026, paid by Sam, £90.00, Your part £30.00"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Dinner, .*You are not in this one$/)).toBeOnTheScreen();
    expect(screen.queryByTestId("shared-group-who")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Choose another name" }));
    expect(onChoose).toHaveBeenCalledWith(null);
  });

  it("moves a screen reader to what took the place of the button it pressed", async () => {
    await render(page(states.pickAName));
    await screen.rerender(page(states.lookingAsSam));
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
    const [toIntro] = jest.mocked(focusScreenReader).mock.calls.at(-1) ?? [];
    await screen.rerender(page(states.pickAName));
    expect(focusScreenReader).toHaveBeenCalledTimes(2);
    // Two places, so neither move can be the other's.
    const [toNames] = jest.mocked(focusScreenReader).mock.calls.at(-1) ?? [];
    expect(toNames).not.toBe(toIntro);
  });

  it("has nothing that could change the group: only names, the notice and no form", async () => {
    await render(page(states.lookingAsSam));
    const pressable = [...screen.getAllByRole("button"), ...screen.getAllByRole("link")];
    expect(pressable.map((b) => stringProp(b, "accessibilityLabel"))).toEqual([
      "Choose another name",
      "How Flump uses these details",
    ]);
  });

  it("a name that has gone can no longer be chosen or looked at as", async () => {
    const people = SHARED_LISBON.people.map((p) => (p.id === PRIYA ? { ...p, name: null } : p));
    await render(page({ ...states.pickAName, me: PRIYA, group: { ...SHARED_LISBON, people } }));
    expect(screen.getByTestId("shared-group-who")).toBeOnTheScreen();
    expect(screen.queryByTestId(`shared-group-pick-${PRIYA}`)).toBeNull();
    expect(screen.getByTestId(`shared-group-pick-${SAM}`)).toBeOnTheScreen();
  });

  it("shows payments, and folds away all but the newest twenty costs", async () => {
    const [dinner] = LISBON_COSTS;
    const [shared] = SHARED_LISBON.costs;
    if (!shared) {
      throw new Error("no cost");
    }
    const costs = Array.from({ length: 21 }, (_, i) => ({
      ...shared,
      id: `${dinner.id.slice(0, -2)}${30 + i}`,
      what: `Cost ${i + 1}`,
    }));
    const payments = [
      {
        id: "00000000-0000-4000-8000-000000000050",
        from: TOM,
        to: SAM,
        amount: 30,
        date: "2026-12-21",
      },
    ];
    await render(page({ ...states.lookingAsSam, group: { ...SHARED_LISBON, costs, payments } }));
    expect(screen.getByLabelText("Tom paid you, 21 Dec 2026, £30.00")).toBeOnTheScreen();
    expect(screen.getByText("Cost 20")).toBeOnTheScreen();
    expect(screen.queryByText("Cost 21")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Show older costs" }));
    expect(screen.getByText("Cost 21")).toBeOnTheScreen();
  });

  it("with no costs, says so", async () => {
    await render(page(states.empty));
    expect(screen.getByText("Nobody has added a cost.")).toBeOnTheScreen();
    expect(screen.queryByTestId("shared-group-settle")).toBeNull();
  });

  it.each(Object.entries(states))("holds at 200%% text: %s", async (_, props) => {
    await expectHoldsAtDoubleText(<SharedGroupDetails {...props} />);
  });
});
