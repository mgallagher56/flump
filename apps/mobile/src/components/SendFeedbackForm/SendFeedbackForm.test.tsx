import { FEEDBACK } from "@flump/copy/feedback";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { ScrollFieldIntoView } from "../../device/keyboardInset";
import { stringProp } from "../../testing/hostTree";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SendFeedbackForm } from "./SendFeedbackForm";
import type { SendFeedbackFormProps } from "./SendFeedbackForm";
import { sendFeedbackFormStates } from "./SendFeedbackForm.states";

const draw = (props: SendFeedbackFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <SendFeedbackForm {...props} />
    </ThemeProvider>,
  );

const messageField = () => screen.getByLabelText(FEEDBACK.messageLabel);
const sendButton = () => screen.getByTestId("send-feedback-form-send");

describe("SendFeedbackForm", () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    jest.useRealTimers();
    announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows web's labels, the three kinds in web's order, the privacy note and the small print", async () => {
    await draw(sendFeedbackFormStates.empty);
    expect(screen.getByText(FEEDBACK.intro)).toBeOnTheScreen();
    const group = screen.getByTestId("send-feedback-form-kind");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(group.props.accessibilityLabel).toBe("What is it about?");
    expect(screen.getAllByRole("radio").map((r) => stringProp(r, "accessibilityLabel"))).toEqual([
      "Something is not working",
      "Something is hard to use",
      "An idea",
    ]);
    expect(
      screen.getByText("Please leave out account numbers and amounts unless they help explain it."),
    ).toBeOnTheScreen();
    expect(screen.getByText(FEEDBACK.smallPrint)).toBeOnTheScreen();
    expect(messageField().props.multiline).toBe(true);
    expect(messageField().props.maxLength).toBe(4000);
    expect(screen.getByRole("button", { name: "Send feedback" })).toBeOnTheScreen();
  });

  it("the message brings itself, the lines under it and Send above the keyboard, on focus and as it grows (iPhone device check)", async () => {
    const show = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <ScrollFieldIntoView.Provider value={show}>
          <SendFeedbackForm {...sendFeedbackFormStates.empty} />
        </ScrollFieldIntoView.Provider>
      </ThemeProvider>,
    );
    await fireEvent(messageField(), "focus");
    await fireEvent(messageField(), "contentSizeChange", {
      nativeEvent: { contentSize: { width: 300, height: 200 } },
    });
    expect(show).toHaveBeenCalledTimes(2);
    // Not the message's FormField alone, which ends at the hint and left Send under the keyboard.
    // Jest's View is a component instance: named here by its test id (a failed toBe on the
    // instance itself would print the whole tree).
    const frameIds = show.mock.calls.map(
      ([frame]: [{ props?: { testID?: unknown } } | null]) => frame?.props?.testID,
    );
    expect(frameIds).toEqual(["send-feedback-form-reach", "send-feedback-form-reach"]);
    // Taller than the room above the keyboard (an iPhone SE, large text), its end, Send, comes up.
    expect(show).toHaveBeenNthCalledWith(1, expect.anything(), { keepEnd: true });
    expect(show).toHaveBeenNthCalledWith(2, expect.anything(), { keepEnd: true });
    const reach = screen.getByTestId("send-feedback-form-reach");
    expect(within(reach).getByTestId("send-feedback-form-send")).toBeOnTheScreen();
    expect(within(reach).getByTestId("send-feedback-form-cancel")).toBeOnTheScreen();
    // The small print sits above the message, keeping the part to bring up short.
    expect(within(reach).queryByText(FEEDBACK.smallPrint)).toBeNull();
    expect(screen.getByText(FEEDBACK.smallPrint)).toBeOnTheScreen();
  });

  it("refuses an empty form, says why on each field, reads out the first and sends nothing", async () => {
    const onSubmit = jest.fn();
    await draw({ ...sendFeedbackFormStates.empty, onSubmit });
    await userEvent.setup().press(sendButton());
    expect(screen.getByText("Choose what it is about")).toBeOnTheScreen();
    expect(screen.getByText("Write your message")).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith("Choose what it is about");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("android: the live regions read the errors, so nothing is announced as well", async () => {
    await onPlatform("android", async () => {
      await draw(sendFeedbackFormStates.empty);
      announce.mockClear();
      await fireEvent.press(sendButton());
      expect(screen.getByText("Write your message")).toBeOnTheScreen();
      expect(announce).not.toHaveBeenCalled();
    });
  });

  it("reports an edit of the kind or the message", async () => {
    const onEdit = jest.fn();
    await draw({ ...sendFeedbackFormStates.empty, onEdit });
    await fireEvent.press(screen.getByTestId("send-feedback-form-kind-bug"));
    await fireEvent.changeText(messageField(), "Words");
    expect(onEdit).toHaveBeenCalledTimes(2);
  });

  it("with a kind but only spaces typed, asks for the message", async () => {
    const onSubmit = jest.fn();
    await draw({ ...sendFeedbackFormStates.empty, onSubmit });
    await fireEvent.press(screen.getByTestId("send-feedback-form-kind-idea"));
    await fireEvent.changeText(messageField(), "   ");
    await userEvent.setup().press(sendButton());
    expect(screen.queryByText("Choose what it is about")).toBeNull();
    expect(announce).toHaveBeenCalledWith("Write your message");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends the chosen kind and the trimmed message", async () => {
    const onSubmit = jest.fn();
    await draw({ ...sendFeedbackFormStates.empty, onSubmit });
    await fireEvent.press(screen.getByTestId("send-feedback-form-kind-problem"));
    await fireEvent.changeText(messageField(), "  The check-in is hard to find.\n");
    await userEvent.setup().press(sendButton());
    expect(onSubmit.mock.calls).toEqual([
      [{ kind: "problem", message: "The check-in is hard to find." }],
    ]);
  });

  it("while sending: the button says so and is busy, the message is locked, and a press sends nothing", async () => {
    const onSubmit = jest.fn();
    await draw({ ...sendFeedbackFormStates.sending, onSubmit });
    expect(screen.getByRole("button", { name: "Sending…" })).toBeOnTheScreen();
    expect(sendButton().props.accessibilityState).toMatchObject({ busy: true });
    expect(messageField().props.editable).toBe(false);
    expect(screen.getByTestId("send-feedback-form-cancel").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(sendButton());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("failed: keeps the words and says what happened, with the caller's reason or web's fallback", async () => {
    await draw(sendFeedbackFormStates.failed);
    expect(messageField().props.value).toBe("The check-in is hard to find.");
    expect(screen.getByTestId("send-feedback-form-error")).toHaveTextContent(FEEDBACK.failed);
    // Beside the buttons, inside the part brought above the keyboard with them.
    expect(
      within(screen.getByTestId("send-feedback-form-reach")).getByTestId(
        "send-feedback-form-error",
      ),
    ).toBeOnTheScreen();
    await draw({ ...sendFeedbackFormStates.failed, error: FEEDBACK.offlineFailed });
    expect(screen.getByTestId("send-feedback-form-error")).toHaveTextContent(
      FEEDBACK.offlineFailed,
    );
  });

  it("no error line while editing", async () => {
    await draw(sendFeedbackFormStates.filled);
    expect(screen.queryByTestId("send-feedback-form-error")).toBeNull();
    expect(screen.queryByTestId("send-feedback-form-offline")).toBeNull();
  });

  it("offline: says so, keeps the words, and Send is off", async () => {
    const onSubmit = jest.fn();
    await draw({ ...sendFeedbackFormStates.offline, onSubmit });
    expect(screen.getByTestId("send-feedback-form-offline")).toHaveTextContent(
      FEEDBACK.offlineNote,
    );
    expect(messageField().props.value).toBe("The chart on Home does not load.");
    expect(sendButton().props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(sendButton());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sent: the confirmation is read out, the form is gone, and Close closes", async () => {
    const onClose = jest.fn();
    await draw({ ...sendFeedbackFormStates.sent, onClose });
    expect(screen.getByTestId("send-feedback-form-sent-text")).toHaveTextContent(
      `${FEEDBACK.sentTitle}. ${FEEDBACK.sent}`,
    );
    expect(screen.getByTestId("send-feedback-form-sent-text").props.accessibilityRole).toBe(
      "alert",
    );
    expect(screen.queryByLabelText(FEEDBACK.messageLabel)).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Cancel closes without sending", async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();
    await draw({ ...sendFeedbackFormStates.filled, onClose, onSubmit });
    await userEvent.setup().press(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(Object.entries(sendFeedbackFormStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<SendFeedbackForm {...props} />);
    },
  );
});
