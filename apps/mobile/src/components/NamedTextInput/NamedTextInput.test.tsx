import { light } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { onPlatform } from "../../testing/platformOs";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { PercentInput } from "../PercentInput/PercentInput";
import { PhraseConfirm } from "../PhraseConfirm/PhraseConfirm";
import { TextField } from "../TextField/TextField";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { NamedTextInput } from "./NamedTextInput";
import { namedTextInputStates } from "./NamedTextInput.states";

const noop = () => {};
const shell = (ui: ReactElement) => <ThemeProvider scheme="light">{ui}</ThemeProvider>;
const field = (testID: string) => screen.getByTestId(testID);

/** Each field that takes typing, holding something, what it holds and its name. */
const FIELDS: ReadonlyArray<readonly [string, ReactElement, string, string, string]> = [
  [
    "an amount",
    <CurrencyInput
      key="f"
      value={1204.5}
      onValueChange={noop}
      accessibilityLabel="Balance"
      testID="field"
    />,
    "field",
    "1,204.50",
    "Balance",
  ],
  [
    "a percentage",
    <PercentInput
      key="f"
      value={4.5}
      onValueChange={noop}
      accessibilityLabel="Rate"
      testID="field"
    />,
    "field",
    "4.5",
    "Rate",
  ],
  [
    "a whole number",
    <WholeNumberInput
      key="f"
      value={39}
      onValueChange={noop}
      accessibilityLabel="Weeks off"
      testID="field"
    />,
    "field",
    "39",
    "Weeks off",
  ],
  [
    "a line of text",
    <TextField key="f" value="Alex" onChangeText={noop} accessibilityLabel="Name" testID="field" />,
    "field",
    "Alex",
    "Name",
  ],
  [
    "a date's box",
    <DateField key="f" label="Due" value="2027-04-09" onValueChange={noop} testID="field" />,
    "field-year",
    "2027",
    "Due, year",
  ],
  [
    "a phrase, blank",
    <PhraseConfirm
      key="f"
      phrase="DELETE"
      label="Type DELETE"
      confirmLabel="Delete"
      pendingLabel="Deleting"
      onConfirm={noop}
      testID="field"
    />,
    "field-field",
    "",
    "Type DELETE",
  ],
];

describe("NamedTextInput", () => {
  it.each(Object.entries(namedTextInputStates))(
    "%s is named and in the text colour",
    async (_name, props) => {
      await render(shell(<NamedTextInput {...props} />));
      const input = screen.getByLabelText(props.name);
      expect(input).toHaveStyle({ color: light.colors["text.primary"] });
    },
  );

  it.each(FIELDS)(
    "Android: %s points at its name, so TalkBack reads what it holds",
    async (_name, ui, id, words, name) => {
      await onPlatform("android", async () => {
        await render(shell(ui));
        const input = field(id);
        // A label of its own would be said in place of the words.
        expect(input.props.accessibilityLabel).toBeUndefined();
        expect(input.props.value).toBe(words);
        expect(screen.getByLabelText(name).props.testID).toBe(id);
      });
    },
  );

  it.each(FIELDS)("iOS: %s keeps its label", async (_name, ui, id, _words, name) => {
    await render(shell(ui));
    expect(field(id).props.accessibilityLabel).toBe(name);
  });

  it("Android: the name is there for TalkBack to find, but see-through so it is not a stop", async () => {
    await onPlatform("android", async () => {
      await render(shell(<TextField value="Alex" onChangeText={noop} accessibilityLabel="Name" />));
      const name = screen.getByText("Name", { includeHiddenElements: true });
      expect(name.props.importantForAccessibility).toBeUndefined();
      expect(viewStyle(name.props.style)).toMatchObject({ opacity: 0, position: "absolute" });
    });
  });

  it("Android: the name carries the field's error", async () => {
    await onPlatform("android", async () => {
      await render(
        shell(
          <FormField label="Name" error="Enter a name">
            <TextField value="" onChangeText={noop} accessibilityLabel="Name" testID="field" />
          </FormField>,
        ),
      );
      expect(screen.getByLabelText("Name. Enter a name.").props.testID).toBe("field");
    });
  });
});
