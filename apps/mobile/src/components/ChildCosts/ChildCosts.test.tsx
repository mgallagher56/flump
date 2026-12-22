import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChildCosts } from "./ChildCosts";
import type { ChildCostsProps } from "./ChildCosts";
import { childCostsStates as states } from "./ChildCosts.states";

type OnAdd = ChildCostsProps["onAdd"];

const ui = (props: ChildCostsProps) => (
  <ThemeProvider scheme="light">
    <ChildCosts {...props} />
  </ThemeProvider>
);

function setup(result: Awaited<ReturnType<OnAdd>> = "saved") {
  let n = 0;
  const onAdd = jest.fn<ReturnType<OnAdd>, Parameters<OnAdd>>(async () => result);
  const props: ChildCostsProps = { ...states.open, onAdd, makeKey: () => `key-${++n}` };
  return { props, onAdd };
}

const press = (name: string) => userEvent.setup().press(screen.getByRole("button", { name }));

describe("ChildCosts", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is closed until opened, then offers each cost", async () => {
    await render(ui(states.closed));
    expect(screen.queryByRole("button", { name: "Add school meals" })).toBeNull();
    await press("Costs for children");
    for (const name of [
      "Add childcare or nursery",
      "Add after-school club",
      "Add school meals",
      "Add school uniform",
      "Add children's activities",
      "Add pocket money",
      "Add child maintenance",
    ]) {
      expect(screen.getByRole("button", { name })).toBeOnTheScreen();
    }
  });

  it("leaves out a cost already in the budget, whatever its category", async () => {
    await render(ui(states.someAdded));
    expect(screen.queryByRole("button", { name: "Add childcare or nursery" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add school uniform" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add school meals" })).toBeOnTheScreen();
  });

  it("says when the budget has them all", async () => {
    await render(ui(states.allPresent));
    expect(screen.getByText("Your budget already has all of these.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Add / })).toBeNull();
  });

  it.each(["saved", "kept"] as const)("adds the one chosen and says so (%s)", async (result) => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => undefined);
    const { props, onAdd } = setup(result);
    await render(ui(props));
    await press("Add school uniform");
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "School uniform",
        category: "children",
        amount: 0,
        frequency: "annual",
      }),
      "key-1",
    );
    expect(screen.getByText("School uniform added under Children.")).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith("School uniform added under Children.");
  });

  it.each(["failed", "conflict"] as const)(
    "a %s add says so, and its retry keeps the key",
    async (result) => {
      const { props, onAdd } = setup(result);
      await render(ui(props));
      await press("Add pocket money");
      expect(
        screen.getByText("We could not add that item. Nothing has changed. Try again."),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/added under Children/)).toBeNull();
      onAdd.mockResolvedValue("saved");
      await press("Add pocket money");
      expect(onAdd.mock.calls.map(([, key]) => key)).toEqual(["key-1", "key-1"]);
      expect(screen.queryByTestId("child-costs-error")).toBeNull();
    },
  );

  it("a cost deleted and added again is a new add with a new key", async () => {
    const { props, onAdd } = setup();
    // The rows never gain the entry, as if it was deleted straight after each add.
    await render(ui(props));
    await press("Add pocket money");
    await press("Add pocket money");
    expect(onAdd.mock.calls.map(([, key]) => key)).toEqual(["key-1", "key-2"]);
  });

  it("takes one press at a time", async () => {
    const { props, onAdd } = setup();
    let finish: ((result: "saved") => void) | undefined;
    onAdd.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await render(ui(props));
    // Twice before React draws again, so only the ref can stop the second.
    const button = screen.getByRole("button", { name: "Add pocket money" });
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    await press("Add school meals");
    expect(onAdd).toHaveBeenCalledTimes(1);
    await act(async () => finish?.("saved"));
    await press("Add school meals");
    expect(onAdd).toHaveBeenCalledTimes(2);
    await act(async () => finish?.("saved"));
  });

  it("adds nothing while something else on the page is saving", async () => {
    const { props, onAdd } = setup();
    await render(ui({ ...props, disabled: true }));
    await press("Add school meals");
    expect(onAdd).not.toHaveBeenCalled();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<ChildCosts {...props} />);
  });
});
