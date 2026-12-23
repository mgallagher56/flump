import { AI_ANSWERS_COPY, ASK_COPY } from "@flump/api-contract";
import type { AskResponse, AskStatusResponse } from "@flump/api-contract";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import type { AskClient } from "../../data/ask";
import { fail } from "../../data/fakeApi";
import type { RolloutFeatures } from "../../data/features";
import { trackAppEvent } from "../../data/visitCounting";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AskSection } from "./AskSection";
import { ASK_ANSWER, ASK_STATUS, askSectionStates } from "./AskSection.states";

jest.mock("../../data/visitCounting", () => ({ trackAppEvent: jest.fn() }));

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
  { features = OPEN, offline = false, hidden = false, onReport = () => {} } = {},
): React.ReactElement {
  return (
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <AskSection
          page="budget"
          client={client}
          features={features}
          offline={offline}
          onReport={onReport}
        />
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

/** What a spy was handed as the view to focus: its test id and spoken name, when it has them. */
interface FocusTarget {
  testID?: string;
  label?: string;
}

function focusTarget(instance: unknown): FocusTarget {
  if (typeof instance !== "object" || instance === null || !("props" in instance)) {
    return {};
  }
  const { props } = instance;
  if (typeof props !== "object" || props === null) {
    return {};
  }
  const target: FocusTarget = {};
  if ("testID" in props && typeof props.testID === "string") {
    target.testID = props.testID;
  }
  if ("accessibilityLabel" in props && typeof props.accessibilityLabel === "string") {
    target.label = props.accessibilityLabel;
  }
  return target;
}

/**
 * Presses `button` twice before React re-renders, as two quick taps can: its click handler is
 * called twice inside one `act`, so the second call still sees the first render's closure.
 */
async function pressTwiceAtOnce(button: ReturnType<typeof question>) {
  // A screen reader's activate: the Pressable's own click handler, which calls `onPress`.
  const onClick: (event: unknown) => void = button.props.onClick;
  expect(onClick).toEqual(expect.any(Function));
  await act(async () => {
    onClick({ nativeEvent: {} });
    onClick({ nativeEvent: {} });
  });
}

const spies = () => ({
  // Focus goes by node handle, or by a focus event where the test renderer has no handle.
  focus: jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {}),
  events: jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {}),
  announce: jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {}),
});

/** The views a screen reader's focus was sent to, in order. */
const focused = (spied: ReturnType<typeof spies>) =>
  spied.events.mock.calls.filter(([, name]) => name === "focus").map(([view]) => focusTarget(view));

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
    jest.mocked(trackAppEvent).mockClear();
    const client = mockClient({ ...ASK_STATUS, enabled: false });
    await show(client);
    expect(client.status).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("ask-section")).toBeNull();
    // Nothing shown, so nothing counted as opened.
    expect(trackAppEvent).not.toHaveBeenCalled();
  });

  it("counts the questions shown once, as web's ask-open", async () => {
    jest.mocked(trackAppEvent).mockClear();
    const client = mockClient();
    await show(client);
    expect(question(IMPROVE)).toBeEnabled();
    await screen.rerender(ui(client));
    expect(jest.mocked(trackAppEvent).mock.calls).toEqual([[{ name: "ask-open" }]]);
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
    expect(screen.getByText(/£412\.37/)).toBeOnTheScreen();
    expect(screen.getByText(/£180/)).toBeOnTheScreen();
    expect(screen.getByText(/22\.5%/)).toBeOnTheScreen();
    expect(screen.getByTestId("ask-answer-footer")).toHaveTextContent(FOOTER);
    await user.press(screen.getByRole("button", { name: ASK_COPY.askAnother }));
    // The answer used one: 3 allowed, 2 used, 1 left.
    expect(screen.getByTestId("ask-allowance")).toHaveTextContent(
      "Written by AI from your figures. 1 of 3 left this month.",
    );
  });

  it("hands Report this answer to the page it is on", async () => {
    const onReport = jest.fn();
    await show(mockClient(), { onReport });
    const user = userEvent.setup();
    await user.press(question(IMPROVE));
    await user.press(screen.getByTestId("ask-report"));
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("with Hide amounts on, an answer's amounts are the mask, heard as Hidden", async () => {
    await show(mockClient(), { hidden: true });
    await userEvent.setup().press(question(IMPROVE));
    expect(screen.queryByText(/£412\.37/)).toBeNull();
    expect(screen.queryByText(/£180/)).toBeNull();
    expect(screen.getAllByText(HIDE_AMOUNTS.mask, { exact: false })).toHaveLength(2);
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

  it("turning answers on with nothing shared with AI says where to share, and asks nothing", async () => {
    const client = mockClient({ ...ASK_STATUS, optedIn: false });
    client.setConsent.mockImplementationOnce(async () =>
      fail("client", 409, "ai_data_access_required"),
    );
    await show(client);
    const user = userEvent.setup();
    await user.press(question(IMPROVE));
    await user.press(screen.getByRole("button", { name: ASK_COPY.consent.turnOn }));
    expect(screen.getByTestId("ask-fallback")).toHaveTextContent(
      AI_ANSWERS_COPY.dataAccessRequired,
    );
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
    [
      "a 409 for a data set not shared with AI says where to share it",
      async (): Promise<AskResponse> => fail("client", 409, "ai_data_access_required"),
      ASK_COPY.dataAccessRequired,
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

  it("two presses before the first re-render send one question", async () => {
    const client = mockClient(ASK_STATUS, () => new Promise<AskResponse>(() => {}));
    await show(client);
    const button = question(IMPROVE);
    await pressTwiceAtOnce(button);
    expect(client.ask).toHaveBeenCalledTimes(1);
  });

  it("two presses of Turn on before the first re-render save the choice and ask once", async () => {
    const client = mockClient(
      { ...ASK_STATUS, optedIn: false },
      () => new Promise<AskResponse>(() => {}),
    );
    await show(client);
    await userEvent.setup().press(question(IMPROVE));
    const turnOn = screen.getByRole("button", { name: ASK_COPY.consent.turnOn });
    await pressTwiceAtOnce(turnOn);
    expect(client.setConsent).toHaveBeenCalledTimes(1);
    expect(client.ask).toHaveBeenCalledTimes(1);
  });

  describe("for screen readers", () => {
    beforeEach(() => jest.clearAllMocks());

    it("moves focus to the answer when it arrives, and back to the question on Ask another", async () => {
      const spied = spies();
      await show(mockClient());
      const user = userEvent.setup();
      await user.press(question(IMPROVE));
      // The first line of the answer.
      expect(focused(spied)).toHaveLength(1);
      expect(focused(spied)[0]?.label).toBe("You have £412.37 left over each month.");
      await user.press(screen.getByRole("button", { name: ASK_COPY.askAnother }));
      expect(focused(spied)).toHaveLength(2);
      expect(focused(spied)[1]?.testID).toBe("ask-question-budget-improve");
    });

    it("with none left, Ask another moves focus to the line that says so, not a disabled question", async () => {
      const spied = spies();
      await show(mockClient(ASK_STATUS, { ...ASK_ANSWER, remaining: 0 }));
      const user = userEvent.setup();
      await user.press(question(IMPROVE));
      await user.press(screen.getByRole("button", { name: ASK_COPY.askAnother }));
      expect(focused(spied)).toHaveLength(2);
      expect(screen.getByTestId("ask-limit")).toBeOnTheScreen();
      expect(focused(spied)[1]?.testID).toBe("ask-limit");
    });

    it("Not now returns focus to the question that was asked", async () => {
      const spied = spies();
      await show(mockClient({ ...ASK_STATUS, optedIn: false }));
      const user = userEvent.setup();
      await user.press(question(KEEP_TO));
      expect(focused(spied)).toHaveLength(0);
      await user.press(screen.getByRole("button", { name: ASK_COPY.consent.notNow }));
      expect(focused(spied)).toHaveLength(1);
      expect(focused(spied)[0]?.testID).toBe("ask-question-budget-keep-to");
    });

    it("on iOS reads out the writing line, then the fallback", async () => {
      const { announce } = spies();
      let finish: ((r: AskResponse) => void) | null = null;
      const client = mockClient(
        ASK_STATUS,
        () =>
          new Promise<AskResponse>((resolve) => {
            finish = resolve;
          }),
      );
      await onPlatform("ios", async () => {
        await show(client);
        await userEvent.setup().press(question(IMPROVE));
        expect(announce.mock.calls).toEqual([[ASK_COPY.writing]]);
        await act(async () =>
          finish?.({ status: "fallback", questionId: "budget-improve", reason: "busy" }),
        );
      });
      expect(announce).toHaveBeenCalledTimes(2);
      expect(announce.mock.calls[1]?.[0]).toBe(
        "We could not write an answer just now. Nothing was used. Try again in a few minutes.",
      );
    });

    it("on iOS reads out the missing line, the limit line and a failed consent", async () => {
      const { announce } = spies();
      await onPlatform("ios", async () => {
        await show(askSectionStates.missing.client);
        await userEvent.setup().press(question(IMPROVE));
      });
      expect(announce.mock.calls.at(-1)?.[0]).toBe(
        "Add your income to your budget to get this answer.",
      );
      announce.mockClear();
      await screen.unmount();
      await onPlatform("ios", async () => {
        await show(
          mockClient(ASK_STATUS, {
            status: "limit_reached",
            questionId: "budget-improve",
            resetsOn: "2027-02-01",
          }),
        );
        await userEvent.setup().press(question(IMPROVE));
      });
      expect(announce.mock.calls.at(-1)?.[0]).toBe(
        "You've used your 3 questions this month. They reset on 1 February.",
      );
      announce.mockClear();
      await screen.unmount();
      const client = mockClient({ ...ASK_STATUS, optedIn: false });
      client.setConsent.mockRejectedValueOnce(new Error("network"));
      await onPlatform("ios", async () => {
        await show(client);
        const user = userEvent.setup();
        await user.press(question(IMPROVE));
        await user.press(screen.getByRole("button", { name: ASK_COPY.consent.turnOn }));
      });
      expect(announce.mock.calls.at(-1)?.[0]).toBe(ASK_COPY.consent.failed);
    });

    it("on Android leaves the lines to their live regions", async () => {
      const { announce } = spies();
      await onPlatform("android", async () => {
        await show(mockClient());
        await fireEvent.press(question(IMPROVE));
      });
      expect(announce).not.toHaveBeenCalled();
    });
  });

  it.each(Object.entries(askSectionStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<AskSection {...props} />, {
      ready: async () => {
        await act(async () => {});
      },
    });
  });
});
