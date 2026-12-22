import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { CountryContext } from "../../country/ukRules";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BtlOverview } from "./BtlOverview";
import type { BtlOverviewProps } from "./BtlOverview";
import { btlOverviewStates } from "./BtlOverview.states";

const draw = (props: BtlOverviewProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <BtlOverview {...props} />
    </ThemeProvider>,
  );

const PROMPT = "Add rent in Self Assessment, linked to a property, to see that property's yield.";

describe("BtlOverview", () => {
  it("web's heading and description, the count and each property with its yield", async () => {
    await draw(btlOverviewStates.withYield);
    expect(screen.getByRole("header", { name: "Your buy to let properties" })).toBeOnTheScreen();
    expect(screen.getByText("The properties you let, as saved on Accounts.")).toBeOnTheScreen();
    expect(screen.getByText("1 property")).toBeOnTheScreen();
    expect(screen.getByLabelText("Rental properties")).toBeOnTheScreen();
    // The engine's 6 to one decimal place, as web's yieldFormat.
    expect(screen.getByLabelText("Flat 2, Gross yield 6.0%")).toBeOnTheScreen();
    expect(screen.queryByText(PROMPT)).toBeNull();
  });

  it("a property with no linked rent shows no yield, and web's prompt shows", async () => {
    await draw(btlOverviewStates.someWithoutRent);
    expect(screen.getByText("2 properties")).toBeOnTheScreen();
    expect(screen.getByLabelText("Flat 2, Gross yield 6.0%")).toBeOnTheScreen();
    expect(screen.getByLabelText("Harbour Street")).toBeOnTheScreen();
    expect(screen.getAllByText(/^Gross yield/)).toHaveLength(1);
    expect(screen.getByText(PROMPT)).toBeOnTheScreen();
  });

  it("rounds a yield to one decimal place", async () => {
    // 4.26 is 4.3 to one place; 5 is 5.0.
    await draw({
      ...btlOverviewStates.withYield,
      properties: [
        { id: "a", name: "A", yieldPct: 4.26 },
        { id: "b", name: "B", yieldPct: 5 },
      ],
    });
    expect(screen.getByLabelText("A, Gross yield 4.3%")).toBeOnTheScreen();
    expect(screen.getByLabelText("B, Gross yield 5.0%")).toBeOnTheScreen();
  });

  it("no property saved: web's line, no list and no prompt", async () => {
    await draw(btlOverviewStates.noProperties);
    expect(screen.getByText("No rental property saved yet")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Rental properties")).toBeNull();
    expect(screen.queryByText(PROMPT)).toBeNull();
  });

  it("no property saved: adds it here, not on Accounts", async () => {
    const onAddProperty = jest.fn();
    const onManage = jest.fn();
    await draw({ ...btlOverviewStates.noProperties, onAddProperty, onManage });
    expect(screen.queryByRole("button", { name: "Edit on Accounts" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Add the property you let" }));
    expect(onAddProperty).toHaveBeenCalledTimes(1);
    expect(onManage).not.toHaveBeenCalled();
  });

  it("no property saved and no add: Edit on Accounts stays", async () => {
    await draw(btlOverviewStates.noPropertiesNoAdd);
    expect(screen.getByRole("button", { name: "Edit on Accounts" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Add the property you let" })).toBeNull();
  });

  it("with properties: Edit on Accounts, even when an add is given", async () => {
    await draw({ ...btlOverviewStates.withYield, onAddProperty: jest.fn() });
    expect(screen.getByRole("button", { name: "Edit on Accounts" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Add the property you let" })).toBeNull();
  });

  it("Edit on Accounts calls back", async () => {
    const onManage = jest.fn();
    await draw({ ...btlOverviewStates.noRent, onManage });
    expect(screen.getByText(PROMPT)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Edit on Accounts" }));
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("no red or warning colour in %s", async (scheme, set) => {
    await draw(btlOverviewStates.someWithoutRent, scheme);
    const json = JSON.stringify(screen.toJSON());
    for (const token of [
      "status.danger.text",
      "status.danger.solid",
      "status.warning.text",
      "status.warning.solid",
    ] as const) {
      expect(json).not.toContain(JSON.stringify(set.colors[token]));
    }
  });

  it.each(Object.entries(btlOverviewStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<BtlOverview {...props} />);
  });
});

describe("BtlOverview outside the UK", () => {
  it("keeps the properties and does not point at Self Assessment", async () => {
    await render(
      <ThemeProvider scheme="light">
        <CountryContext.Provider value="IE">
          <BtlOverview {...btlOverviewStates.someWithoutRent} />
        </CountryContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.getByText("Harbour Street")).toBeOnTheScreen();
    expect(screen.queryByText(PROMPT)).toBeNull();
  });
});
