import { onPlatform } from "../testing/platformOs";
import { numericKeyboardProps } from "./numericKeyboard";

const submit = () => undefined;

describe("numericKeyboardProps", () => {
  it.each([
    ["number-pad", { inputAccessoryViewButtonLabel: "Done" }],
    ["decimal-pad", { inputAccessoryViewButtonLabel: "Done" }],
    ["numeric", { inputAccessoryViewButtonLabel: "Done" }],
    // Has its own return key, so no toolbar.
    ["numbers-and-punctuation", {}],
  ] as const)(
    "iOS, %s: the keyboard's key only closes the keyboard, so it never submits",
    async (keyboardType, toolbar) => {
      const props = await onPlatform("ios", () => numericKeyboardProps(keyboardType, submit));
      expect(props).toEqual({ keyboardType, submitBehavior: "blurAndSubmit", ...toolbar });
      expect(props).not.toHaveProperty("onSubmitEditing");
    },
  );

  it.each(["email-address", "default", undefined] as const)(
    "iOS, %s keyboard: unchanged, its return key submits",
    async (keyboardType) => {
      const props = await onPlatform("ios", () => numericKeyboardProps(keyboardType, submit));
      expect(props).toEqual({ keyboardType, onSubmitEditing: submit });
    },
  );

  it.each(["number-pad", "decimal-pad", "numeric", "email-address"] as const)(
    "Android, %s: unchanged, the keyboard's key submits",
    async (keyboardType) => {
      const props = await onPlatform("android", () => numericKeyboardProps(keyboardType, submit));
      expect(props).toEqual({ keyboardType, onSubmitEditing: submit });
    },
  );

  it("leaves onSubmitEditing out when the field has none", async () => {
    const props = await onPlatform("android", () => numericKeyboardProps("decimal-pad"));
    expect(props).toEqual({ keyboardType: "decimal-pad" });
  });
});
