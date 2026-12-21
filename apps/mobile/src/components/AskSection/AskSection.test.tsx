import { ASK_COPY } from "@flump/api-contract";
import type { AskResponse, AskStatusResponse } from "@flump/api-contract";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { HIDE_AMOUNTS } from "../../copy/settings";
import type { AskClient } from "../../data/ask";
import { fail } from "../../data/fakeApi";
import type { RolloutFeatures } from "../../data/features";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AskSection } from "./AskSection";
import { ASK_ANSWER, ASK_STATUS, askSectionStates } from "./AskSection.states";

const IMPROVE = "How can I improve my budget?";
const KEEP_TO = "How could I make my budget easier to keep to?";
const FOOTER =
  "Written by AI from your figures. These are general ideas, not advice. What you change is up to you.";
const OPEN: RolloutFeatures = ["ask", "budget"];

/** A client whose every call is a mock: status answers `status`, ask answers `answer`. */
function mockClient(
  status: AskStatusResponse = ASK_STATUS,
  answer: AskResponse | (() => Promise<AskResponse>) = ASK_ANSWER,
) {
  return {
    status: jest.fn(async () => status),
    ask: jest.fn(typeof answer === "function" ? answer : async () => answer),
    setConsent: jest.fn(async (enabled: boolean) => ({ ...status, optedIn: enabled })),
  } satisfies AskClient;
}

function ui(
  client: AskClient,
  { features = OPEN, offline = false, hidden = false } = {},
): React.ReactElement {
  return (
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <AskSection page="budget" client={client} features={features} offline={offline} />
      </HideAmountsContext.Provider>
    </ThemeProvider>
  );
}

async function show(client: AskClient, options?: Parameters<typeof ui>[1]) {
  await render(ui(client, options));
  // Lets the status read settle.
  await act(async () => {});
}

const question = (name: string) => screen.getByRole("button", { name });

describe("AskSection", () => {
  it.each([
    ["the ask flag is off", ["budget"]],
    ["the flags are not known yet", null],
    ["the budget area is off", ["ask"]],
  ] as const)("shows nothing and reads nothing while %s", async (_n, features) => {
    const client = mockClient();
    await show(client, { features: features as RolloutFeatures });
    expect(screen.queryByTestId("ask-section")).toBeNull();
    expect(client.status).not.toHaveBeenCalled();
  });

  it("shows nothing while the backend says AI questions are closed to this person", async () => {
    const client = mockClient({ ...ASK_STATUS, enabled: false });
    await show(client);
    expect(client.status).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("ask-section")).toBeNull();
  });

  it("opted in: the two Budget questions and the month's allowance", async () => {
    await show(mockClient());
    expect(screen.getByRole("header", { name: ASK_COPY.heading })).toBeOnTheScreen();
    expect(question(IMPROVE)).toBeEnabled();
    expect(question(KEEP_TO)).toBeEnabled();
    // 3 allowed, 1 used: 2 left.
    expect(screen.getByTestId("ask-allowance")).toHaveTextContent(
      "Written by AI from your figures. 2 of 3 left this month.",
    );
  });

  it("an answer replaces the questions, with its figures, the fixed footer and Ask another", async () => {
    const client = mockClient();
    await show(client);
    const user = userEvent.setup();
    await user.press(question(IMPROVE));
    expect(client.ask.mock.calls).toEqual([["budget-improve"]]);
    expect(screen.getByTestId("ask-answer")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: IMPROVE })).toBeNull();
    // 412.37 has pence, so to the penny; 180 is whole pounds; 22.5 keeps its one place.
    expect(screen.getByText("£412.37")).toBeOnTheScreen();
    expect(screen.getByText("£180")).toBeOnTheScreen();
    expect(screen.getByText("22.5%")).toBeOnTheScreen();
    expect(screen.getByTestId("ask-answer-footer")).toHaveTextContent(FOOTER);
    await user.press(screen.getByRole("button", { name: ASK_COPY.askAnother }));
    // The answer used one: 3 allowed, 2 used, 1 left.
    expect(screen.getByTestId("ask-allowance")).toHaveTextContent(
      "Written by AI from your figures. 1 of 3 left this month.",
    );
  });

  it("with Hide amounts on, an answer's amounts are the mask, heard as Hidden", async () => {
    await show(mockClient(), { hidden: true });
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.queryByText("£412.37")).toBeNull();
    expect(screen.queryByText("£180")).toBeNull();
    expect(screen.getAllByText(HIDE_AMOUNTS.mask)).toHaveLength(2);
    expect(
      screen.getByLabelText(`You have ${HIDE_AMOUNTS.spoken} left over each month.`),
    ).toBeOnTheScreen();
  });

  it("not opted in: a press asks for consent first and sends nothing until Turn on", async () => {
    const client = mockClient({ ...ASK_STATUS, optedIn: false });
    await show(client);
    const user = userEvent.setup();
    await user.press(question(KEEP_TO));
    expect(screen.getByTestId("ask-consent")).toBeOnTheScreen();
    expect(screen.getByText(ASK_COPY.consent.what)).toBeOnTheScreen();
    expect(screen.getByText(ASK_COPY.consent.who)).toBeOnTheScreen();
    expect(client.ask).not.toHaveBeenCalled();
    expect(client.setConsent).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: ASK_COPY.consent.notNow }));
    expect(screen.queryByTestId("ask-consent")).toBeNull();
    expect(client.setConsent).not.toHaveBeenCalled();

    await user.press(question(KEEP_TO));
    await user.press(screen.getByRole("button", { name: ASK_COPY.consent.turnOn }));
    expect(client.setConsent.mock.calls).toEqual([[true]]);
    expect(client.ask.mock.calls).toEqual([["budget-keep-to"]]);
    expect(screen.getByTestId("ask-answer")).toBeOnTheScreen();
  });

  it("a consent save that fails says nothing changed and asks nothing", async () => {
    const client = mockClient({ ...ASK_STATUS, optedIn: false });
    client.setConsent.mockRejectedValueOnce(new Error("network"));
    await show(client);
    const user = userEvent.setup();
    await user.press(question(IMPROVE));
    await user.press(screen.getByRole("button", { name: ASK_COPY.consent.turnOn }));
    expect(screen.getByTestId("ask-consent-failed")).toHaveTextContent(ASK_COPY.consent.failed);
    expect(client.ask).not.toHaveBeenCalled();
  });

  it("the backend's consent refusal opens the consent step", async () => {
    const client = mockClient(ASK_STATUS, async () =>
      fail("forbidden", 403, "ask_consent_required"),
    );
    await show(client);
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.getByTestId("ask-consent")).toBeOnTheScreen();
  });

  it("offline after opening: the questions are disabled, the line says why, and nothing is sent", async () => {
    const client = mockClient();
    await show(client);
    await screen.rerender(ui(client, { offline: true }));
    expect(question(IMPROVE)).toBeDisabled();
    expect(question(KEEP_TO)).toBeDisabled();
    expect(screen.getByTestId("ask-offline")).toHaveTextContent("Needs a connection");
    await userEvent.setup().press(question(IMPROVE));
    expect(client.ask).not.toHaveBeenCalled();
  });

  it("opened offline: reads nothing and shows nothing", async () => {
    const client = mockClient();
    await show(client, { offline: true });
    expect(client.status).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ask-section")).toBeNull();
  });

  it("at the month's limit: the questions are disabled with the reset day", async () => {
    const client = mockClient({ ...ASK_STATUS, used: 3 });
    await show(client);
    expect(question(IMPROVE)).toBeDisabled();
    expect(screen.getByTestId("ask-limit")).toHaveTextContent(
      "You've used your 3 questions this month. They reset on 1 January.",
    );
  });

  it("one question left (2 of 3 used) is not the limit", async () => {
    await show(mockClient({ ...ASK_STATUS, used: 2 }));
    expect(screen.queryByTestId("ask-limit")).toBeNull();
    expect(question(IMPROVE)).toBeEnabled();
  });

  it("the limit reached on a press: the reset day, and the questions disabled", async () => {
    const client = mockClient(ASK_STATUS, {
      status: "limit_reached",
      questionId: "budget-improve",
      resetsOn: "2027-02-01",
    });
    await show(client);
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.getByTestId("ask-limit")).toHaveTextContent(
      "You've used your 3 questions this month. They reset on 1 February.",
    );
    expect(question(KEEP_TO)).toBeDisabled();
  });

  it("a missing figure names it, beside the questions", async () => {
    await show(askSectionStates.missing.client);
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.getByTestId("ask-missing")).toHaveTextContent(
      "Add your income to your budget to get this answer.",
    );
    expect(question(IMPROVE)).toBeEnabled();
  });

  it.each([
    [
      "a fallback says nothing was used",
      async (): Promise<AskResponse> => ({
        status: "fallback",
        questionId: "budget-improve",
        reason: "busy",
      }),
      "We could not write an answer just now. Nothing was used. Try again in a few minutes.",
    ],
    [
      "a lost connection cannot say whether one was used",
      async (): Promise<AskResponse> => fail("unavailable"),
      "We could not get an answer. Try again.",
    ],
    [
      "a 429 says nothing was used",
      async (): Promise<AskResponse> => fail("rate-limited", 429),
      "We could not ask that just now. Nothing was used. Try again in a minute.",
    ],
    [
      "a 401 asks to sign in again",
      async (): Promise<AskResponse> => fail("unauthorised", 401),
      "Your session has ended. Sign in again to ask.",
    ],
  ])("no answer: %s", async (_n, answer, line) => {
    await show(mockClient(ASK_STATUS, answer));
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.getByTestId("ask-fallback")).toHaveTextContent(line);
    expect(screen.queryByTestId("ask-answer")).toBeNull();
  });

  it("the area closing on a press hides the section", async () => {
    await show(mockClient(ASK_STATUS, async () => fail("not-found", 404, "feature_disabled")));
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.queryByTestId("ask-section")).toBeNull();
  });

  it("sends one question at a time: a second press while writing does nothing", async () => {
    let finish: ((r: AskResponse) => void) | null = null;
    const client = mockClient(
      ASK_STATUS,
      () =>
        new Promise<AskResponse>((resolve) => {
          finish = resolve;
        }),
    );
    await show(client);
    const user = userEvent.setup();
    await user.press(question(IMPROVE));
    expect(screen.getByTestId("ask-writing")).toHaveTextContent(ASK_COPY.writing);
    expect(question(KEEP_TO)).toBeDisabled();
    await user.press(question(IMPROVE));
    expect(client.ask).toHaveBeenCalledTimes(1);
    await act(async () => finish?.(ASK_ANSWER));
    expect(screen.getByTestId("ask-answer")).toBeOnTheScreen();
  });

  it.each(Object.entries(askSectionStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<AskSection {...props} />, {
      ready: async () => {
        await act(async () => {});
      },
    });
  });
});
