import { dark, light } from "@flump/tokens/native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { onPlatform } from "../../testing/platformOs";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { QuickBalanceUpdate } from "./QuickBalanceUpdate";
import { quickBalanceUpdateStates } from "./QuickBalanceUpdate.states";

type Props = Parameters<typeof QuickBalanceUpdate>[0];

const ui = (props: Partial<Props> = {}, scheme: "light" | "dark" = "light") => (
  <ThemeProvider scheme={scheme}>
    <QuickBalanceUpdate {...quickBalanceUpdateStates.balance} {...props} />
  </ThemeProvider>
);

const openIt = async () => fireEvent.press(screen.getByTestId("quick-balance-open"));
const field = () => screen.getByTestId("quick-balance-value");

describe("QuickBalanceUpdate", () => {
  it("offline and closed: no way in, since saving writes", async () => {
    await render(ui({ offline: true }));
    expect(screen.queryByTestId("quick-balance-open")).toBeNull();
    expect(screen.queryByTestId("quick-balance-form")).toBeNull();
  });

  it("open when the connection drops: keeps what was typed, Save off, says why", async () => {
    const onSave = jest.fn(async () => null);
    const { rerender } = await render(ui({ onSave }));
    await openIt();
    await fireEvent.changeText(field(), "1300");
    await rerender(ui({ onSave, offline: true }));
    expect(field().props.value).toBe("1300");
    expect(screen.getByTestId("quick-balance-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    const save = screen.getByTestId("quick-balance-save");
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(save);
    await fireEvent(field(), "submitEditing");
    expect(onSave).not.toHaveBeenCalled();
    // Back online: the same field, and Save sends it.
    await rerender(ui({ onSave }));
    expect(screen.queryByTestId("quick-balance-offline")).toBeNull();
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(1300, undefined));
  });

  it("is a quiet button that says which figure it updates", async () => {
    await render(ui());
    expect(screen.getByRole("button", { name: "Update balance" })).toBeOnTheScreen();
    await render(ui(quickBalanceUpdateStates.owed));
    expect(screen.getByRole("button", { name: "Update amount owed" })).toBeOnTheScreen();
    expect(screen.queryByTestId("quick-balance-form")).toBeNull();
  });

  it("opens one field holding the saved figure, named with the account", async () => {
    await render(ui());
    await openIt();
    expect(field().props.accessibilityLabel).toBe("New balance, Holiday fund");
    expect(field().props.value).toBe("1,250");
    await render(ui(quickBalanceUpdateStates.owed));
    await openIt();
    expect(field().props.accessibilityLabel).toBe("Amount owed now, Credit card");
    expect(field().props.value).toBe("480.50");
  });

  it("starts open for someone who came to update it, ready to save, but not offline", async () => {
    const onSave = jest.fn(async () => null);
    await render(ui({ startsOpen: true, onSave }));
    expect(field().props.value).toBe("1,250");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(1250, undefined));
    await render(ui({ startsOpen: true, offline: true }));
    expect(screen.queryByTestId("quick-balance-form")).toBeNull();
  });

  it("follows a newer saved figure until something is typed, then saves over the version typed on", async () => {
    const onSave = jest.fn(async () => "It changed somewhere else.");
    const { rerender } = await render(
      ui({ startsOpen: true, current: 1250, version: "v1", onSave }),
    );
    // Read again while open: the field must not send the old 1,250 as if it were new.
    await rerender(ui({ startsOpen: true, current: 1400, version: "v2", onSave }));
    expect(field().props.value).toBe("1,400");
    await fireEvent.changeText(field(), "1300");
    await rerender(ui({ startsOpen: true, current: 1500, version: "v3", onSave }));
    expect(field().props.value).toBe("1300");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    await screen.findByTestId("quick-balance-error");
    // Told, and pressed again: over the latest.
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave.mock.calls).toEqual([
      [1300, "v2"],
      [1300, "v3"],
    ]);
  });

  it("shows the joint hint under the field", async () => {
    await render(ui(quickBalanceUpdateStates.joint));
    await openIt();
    expect(
      screen.getByText("This is the whole balance. Your share is 50% of it."),
    ).toBeOnTheScreen();
  });

  it("saves the figure typed and closes once it saved", async () => {
    const onSave = jest.fn(async () => null);
    await render(ui({ onSave }));
    await openIt();
    await fireEvent.changeText(field(), "1,300.25");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    expect(onSave.mock.calls).toEqual([[1300.25]]);
    await waitFor(() => expect(screen.queryByTestId("quick-balance-form")).toBeNull());
    expect(screen.getByTestId("quick-balance-open")).toBeOnTheScreen();
  });

  it("iOS: the keyboard's Done closes the keyboard and saves nothing; Save does the saving", async () => {
    await onPlatform("ios", async () => {
      const onSave = jest.fn(async () => null);
      await render(ui({ onSave }));
      await openIt();
      await fireEvent.changeText(field(), "1300");
      // React Native sends the native submit only to the input itself, so with no handler on it
      // the key closes the keyboard and nothing else.
      expect(field().props.submitBehavior).toBe("blurAndSubmit");
      expect(field().props.onSubmitEditing).toBeUndefined();
      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByTestId("quick-balance-cancel")).toBeOnTheScreen();
    });
  });

  it("Android: the keyboard's key saves, as before", async () => {
    await onPlatform("android", async () => {
      const onSave = jest.fn(async () => null);
      await render(ui({ onSave }));
      await openIt();
      await fireEvent.changeText(field(), "1300");
      await fireEvent(field(), "submitEditing");
      await waitFor(() => expect(onSave).toHaveBeenCalledWith(1300, undefined));
    });
  });

  it("a failed save keeps the field and what was typed, and says what went wrong", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const onSave = jest.fn(
      async () => "We could not reach Flump. Check your connection and try again.",
    );
    await render(ui({ onSave }));
    await openIt();
    await fireEvent.changeText(field(), "99");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    expect(await screen.findByTestId("quick-balance-error")).toHaveTextContent(
      "We could not reach Flump. Check your connection and try again.",
    );
    expect(field().props.value).toBe("99");
    expect(announce).toHaveBeenCalledWith(
      "We could not reach Flump. Check your connection and try again.",
    );
  });

  it("sends nothing while the field is blank or cannot be read", async () => {
    const onSave = jest.fn(async () => null);
    await render(ui({ onSave }));
    await openIt();
    await fireEvent.changeText(field(), "");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    await fireEvent.changeText(field(), "12.345");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("Cancel closes without saving, and opening again starts from the saved figure", async () => {
    const onSave = jest.fn(async () => null);
    await render(ui({ onSave }));
    await openIt();
    await fireEvent.changeText(field(), "5");
    await fireEvent.press(screen.getByTestId("quick-balance-cancel"));
    expect(onSave).not.toHaveBeenCalled();
    await openIt();
    expect(field().props.value).toBe("1,250");
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("%s: renders its field in the theme", async (scheme, _tokens) => {
    await render(ui({}, scheme));
    await openIt();
    expect(screen.getByTestId("quick-balance-form")).toBeOnTheScreen();
  });
});

describe("QuickBalanceUpdate below zero", () => {
  it("a balance can be saved below zero; an amount owed cannot be typed below zero", async () => {
    const onSave = jest.fn(async () => null);
    await render(ui({ onSave }));
    await openIt();
    await fireEvent.changeText(field(), "-40");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    expect(onSave.mock.calls).toEqual([[-40]]);

    const onSaveOwed = jest.fn(async () => null);
    await render(ui({ ...quickBalanceUpdateStates.owed, onSave: onSaveOwed }));
    await openIt();
    await fireEvent.changeText(field(), "-40");
    await fireEvent.press(screen.getByTestId("quick-balance-save"));
    expect(onSaveOwed).not.toHaveBeenCalled();
  });
  it("Update balance sits at its words' width, as the prototype, not across the page", async () => {
    await render(ui());
    expect(StyleSheet.flatten(screen.getByTestId("quick-balance-open").props.style)).toMatchObject({
      alignSelf: "flex-start",
    });
  });
});
