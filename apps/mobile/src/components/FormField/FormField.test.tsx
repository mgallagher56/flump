import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { Text } from "../Text/Text";
import { FormField } from "./FormField";
import { formFieldStates } from "./FormField.states";

const textOf = (words: string) => textStyle(screen.getByText(words).props.style);

describe("FormField", () => {
  afterEach(() => jest.restoreAllMocks());

  it("shows the label, the control and the hint", async () => {
    await render(
      <ThemeProvider scheme="light">
        <FormField label="Savings" hint="The balance on your latest statement.">
          <Text>control</Text>
        </FormField>
      </ThemeProvider>,
    );
    expect(screen.getByText("Savings")).toBeOnTheScreen();
    expect(screen.getByText("control")).toBeOnTheScreen();
    expect(textOf("The balance on your latest statement.").color).toBe(
      light.colors["text.secondary"],
    );
  });

  it("an info button sits beside the label, over the control, and opens between them", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={1.1}>
        <FormField
          label="Your own goal"
          info={{ term: "Your own goal", body: "What you want to reach.", testID: "goal" }}
          testID="field"
        >
          <Text testID="control">control</Text>
        </FormField>
      </ThemeProvider>,
    );
    const row = within(screen.getByTestId("goal-row"));
    expect(viewStyle(screen.getByTestId("goal-row").props.style).alignItems).toBe("flex-end");
    expect(row.getByText("Your own goal")).toBeOnTheScreen();
    const button = row.getByRole("button", { name: "About Your own goal" });
    await userEvent.setup().press(button);
    expect(
      screen
        .getAllByText(/Your own goal|What you want|control/)
        .map((node) => String(node.props.children)),
    ).toEqual(["Your own goal", "What you want to reach.", "control"]);
  });

  it.each([
    // Glyph 16, line 19.6: 4 + (19.6 - 16) / 2 = 5.8.
    [1, 5.8],
    // Glyph 32, line 39.2: 4 + (39.2 - 32) / 2 = 7.6.
    [2, 7.6],
    // Glyph 32 (it stops at twice), line 60.76: 4 + (60.76 - 32) / 2 = 18.38.
    [3.1, 18.38],
  ] as const)(
    "at %sx text the info button's target stays off the label, the control and the field above",
    async (textScale, paddingBottom) => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: textScale });
      await render(
        <ThemeProvider scheme="light">
          <FormField
            label="Your own goal"
            info={{ term: "Your own goal", body: "Why." }}
            testID="f"
          >
            <Text>control</Text>
          </FormField>
        </ThemeProvider>,
      );
      const field = viewStyle(screen.getByTestId("f").props.style);
      const trigger = viewStyle(
        screen.getByRole("button", { name: "About Your own goal" }).props.style,
      );
      expect(field.gap).toBe(4);
      expect(trigger).toMatchObject({
        minWidth: 48,
        minHeight: 48,
        marginBottom: -4,
        marginTop: -12,
        alignSelf: "flex-end",
        alignItems: "flex-start",
        justifyContent: "flex-end",
      });
      expect(trigger.marginLeft ?? 0).toBe(0);
      expect(trigger.paddingBottom).toBeCloseTo(paddingBottom);
    },
  );

  it("shows no error text when there is no error", async () => {
    await render(
      <ThemeProvider scheme="light">
        <FormField label="Savings" error={null}>
          <Text>control</Text>
        </FormField>
      </ThemeProvider>,
    );
    expect(screen.queryByText("Enter an amount in pounds.")).toBeNull();
    expect(screen.getAllByText(/.+/)).toHaveLength(2);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("an error is red, read out politely, in %s", async (scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <FormField label="Savings" error="Enter an amount in pounds.">
          <Text>control</Text>
        </FormField>
      </ThemeProvider>,
    );
    const error = screen.getByText("Enter an amount in pounds.");
    expect(error.props.accessibilityLiveRegion).toBe("polite");
    expect(textOf("Enter an amount in pounds.").color).toBe(tokens.colors["status.danger.text"]);
    expect(textOf("Savings").color).toBe(tokens.colors["text.primary"]);
  });

  it.each(Object.entries(formFieldStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<FormField {...props} />);
  });
});

describe("FormField's error on its control (S8 device check)", () => {
  it("the control inside carries the error in its accessible name; its hint stays its own", async () => {
    await render(
      <ThemeProvider scheme="light">
        <FormField label="Balance" error="Enter the balance. Use 0 if it is empty.">
          <CurrencyInput
            value={null}
            onValueChange={jest.fn()}
            accessibilityLabel="Balance"
            accessibilityHint="Your latest statement balance"
            testID="b"
          />
        </FormField>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("b").props.accessibilityLabel).toBe(
      "Balance. Enter the balance. Use 0 if it is empty.",
    );
    expect(screen.getByTestId("b").props.accessibilityHint).toBe("Your latest statement balance");
  });

  it("with no error the control keeps its own name and hint", async () => {
    await render(
      <ThemeProvider scheme="light">
        <FormField label="Balance">
          <CurrencyInput
            value={null}
            onValueChange={jest.fn()}
            accessibilityLabel="Balance"
            accessibilityHint="Your latest statement balance"
            testID="b"
          />
        </FormField>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("b").props.accessibilityHint).toBe("Your latest statement balance");
    expect(screen.getByTestId("b").props.accessibilityLabel).toBe("Balance");
  });
});
