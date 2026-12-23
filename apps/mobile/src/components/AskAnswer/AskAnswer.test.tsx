import { ASK_COPY } from "@flump/api-contract";
import { REPORT_AI_ANSWER } from "@flump/copy/feedback";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AskAnswer } from "./AskAnswer";
import type { AskAnswerProps } from "./AskAnswer";
import { ASK_ANSWER_BLOCKS, askAnswerStates } from "./AskAnswer.states";

async function show(props: AskAnswerProps, hidden = false) {
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <AskAnswer {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );
  return userEvent.setup();
}

const heading = () =>
  screen.getByRole("header", { name: "You have £412.37 left over each month." });

describe("AskAnswer", () => {
  it("fills Flump's figures into the words, en-GB and to the penny only where there are pence", async () => {
    await show(askAnswerStates.answer);
    expect(screen.getByLabelText("You have £412.37 left over each month.")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("You could set your own limit for Eating out, now £180 a month."),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("It may be worth looking at the 22.5% not marked Essential."),
    ).toBeOnTheScreen();
    expect(screen.getByText(ASK_COPY.answerFooter)).toBeOnTheScreen();
  });

  it("its heading steps smaller as one, its figure with its words, where a word would break", async () => {
    const [first] = ASK_ANSWER_BLOCKS;
    const pieces = first?.kind === "paragraph" ? first.pieces : [];
    await show({ ...askAnswerStates.answer, blocks: [{ kind: "heading", pieces }] });
    // One text, so no figure is left at the full size beside smaller words.
    expect(heading().props.children).toBe("You have £412.37 left over each month.");
    await expectWholeWords(heading, 0.875);
  });

  it("offers a way to report the answer", async () => {
    const onReport = jest.fn();
    const user = await show({ ...askAnswerStates.answer, onReport });
    await user.press(screen.getByRole("link", { name: REPORT_AI_ANSWER }));
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("what was sent lists the rounded figures, once each, never the labels, when opened", async () => {
    const user = await show(askAnswerStates.answer);
    expect(screen.queryByTestId("ask-sent-left_over")).toBeNull();
    await user.press(screen.getByRole("button", { name: ASK_COPY.sentHeading }));
    // Sent as 410, not the exact 412.37; 22.5% was sent as 23%.
    expect(screen.getByTestId("ask-sent-left_over")).toHaveTextContent("Left over£410");
    expect(screen.getByTestId("ask-sent-category_2_monthly")).toHaveTextContent(
      "Budget category 2£180",
    );
    expect(screen.getByTestId("ask-sent-not_essential_share")).toHaveTextContent(
      "Not essential share23%",
    );
    expect(screen.queryByTestId("ask-sent-category_2_label")).toBeNull();
  });

  it("leaves what was sent out when an older backend does not say", async () => {
    await show(askAnswerStates.nothingSent);
    expect(screen.queryByTestId("ask-sent")).toBeNull();
  });

  it("with amounts hidden, every amount is the mask, in the answer and in what was sent", async () => {
    const user = await show(askAnswerStates.answer, true);
    expect(screen.queryByText(/£412\.37/)).toBeNull();
    await user.press(screen.getByRole("button", { name: ASK_COPY.sentHeading }));
    expect(screen.queryByText("£410")).toBeNull();
    // Two amounts in the answer, two in what was sent; the percent is not an amount.
    expect(screen.getAllByText(HIDE_AMOUNTS.mask, { exact: false })).toHaveLength(4);
    expect(screen.getByText(/22\.5%/)).toBeOnTheScreen();
  });

  it("Ask another goes back to the questions", async () => {
    const onAskAnother = jest.fn();
    const user = await show({ ...askAnswerStates.answer, onAskAnother });
    await user.press(screen.getByRole("button", { name: ASK_COPY.askAnother }));
    expect(onAskAnother).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(askAnswerStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<AskAnswer {...props} />);
  });
});
