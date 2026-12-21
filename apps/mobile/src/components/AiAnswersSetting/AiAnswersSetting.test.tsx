import { AI_ANSWERS_COPY } from "@flump/api-contract";
import type { AskStatusResponse } from "@flump/api-contract";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { fail } from "../../data/fakeApi";
import type { RolloutFeatures } from "../../data/features";
import { onPlatform } from "../../testing/platformOs";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiAnswersSetting } from "./AiAnswersSetting";
import { aiAnswersSettingStates } from "./AiAnswersSetting.states";

const STATUS: AskStatusResponse = {
  enabled: true,
  optedIn: true,
  used: 0,
  limit: 3,
  resetsOn: "2027-01-01",
};

function mockClient(status: AskStatusResponse = STATUS) {
  return {
    status: jest.fn(async () => status),
    ask: jest.fn(),
    setConsent: jest.fn(async (enabled: boolean) => ({ ...status, optedIn: enabled })),
  };
}

async function show(
  client: ReturnType<typeof mockClient>,
  { features = ["ask"] as RolloutFeatures, offline = false } = {},
) {
  await render(
    <ThemeProvider scheme="light">
      <AiAnswersSetting client={client} features={features} offline={offline} />
    </ThemeProvider>,
  );
  await act(async () => {});
}

const toggle = () => screen.getByRole("switch", { name: AI_ANSWERS_COPY.label });

describe("AiAnswersSetting", () => {
  it.each([
    ["the ask flag is off", ["budget"]],
    ["the flags are not known", null],
  ] as const)("shows nothing and reads nothing while %s", async (_n, features) => {
    const client = mockClient();
    await show(client, { features: features as RolloutFeatures });
    expect(screen.queryByTestId("settings-ai-answers")).toBeNull();
    expect(client.status).not.toHaveBeenCalled();
  });

  it("shows nothing while the backend says AI questions are closed", async () => {
    await show(mockClient({ ...STATUS, enabled: false }));
    expect(screen.queryByTestId("settings-ai-answers")).toBeNull();
  });

  it("on: turning it off saves false and says the saved answers were deleted", async () => {
    const client = mockClient();
    await show(client);
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(toggle().props.accessibilityHint).toBe(AI_ANSWERS_COPY.hintOn);
    await userEvent.setup().press(toggle());
    expect(client.setConsent.mock.calls).toEqual([[false]]);
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(toggle().props.accessibilityHint).toBe(AI_ANSWERS_COPY.hintOff);
    expect(screen.getByTestId("ai-answers-message")).toHaveTextContent(
      "AI answers turned off. Your saved answers were deleted.",
    );
  });

  it("off: turning it on saves true", async () => {
    const client = mockClient({ ...STATUS, optedIn: false });
    await show(client);
    await userEvent.setup().press(toggle());
    expect(client.setConsent.mock.calls).toEqual([[true]]);
    expect(screen.getByTestId("ai-answers-message")).toHaveTextContent("AI answers turned on.");
  });

  it("a save that fails keeps the switch as it was and says nothing changed", async () => {
    const client = mockClient();
    client.setConsent.mockRejectedValueOnce(new Error("network"));
    await show(client);
    await userEvent.setup().press(toggle());
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId("ai-answers-message")).toHaveTextContent(
      "We could not save this choice. Nothing has changed. Try again.",
    );
  });

  it("nothing shared with AI: the switch stays off and says where to share", async () => {
    const client = mockClient({ ...STATUS, optedIn: false });
    client.setConsent.mockImplementationOnce(async () =>
      fail("client", 409, "ai_data_access_required"),
    );
    await show(client);
    await userEvent.setup().press(toggle());
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId("ai-answers-message")).toHaveTextContent(
      AI_ANSWERS_COPY.dataAccessRequired,
    );
  });

  it("the area closing on a save hides the switch, with no failure line", async () => {
    const client = mockClient();
    client.setConsent.mockImplementationOnce(async () =>
      fail("not-found", 404, "feature_disabled"),
    );
    await show(client);
    await userEvent.setup().press(toggle());
    expect(screen.queryByTestId("settings-ai-answers")).toBeNull();
    expect(screen.queryByText(AI_ANSWERS_COPY.failed)).toBeNull();
  });

  beforeEach(() => jest.clearAllMocks());

  it("on iOS reads out the result of a save, and on Android leaves it to the live region", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await onPlatform("ios", async () => {
      await show(mockClient());
      await userEvent.setup().press(toggle());
    });
    expect(announce.mock.calls).toEqual([[AI_ANSWERS_COPY.turnedOff]]);
    announce.mockClear();
    await screen.unmount();
    await onPlatform("android", async () => {
      await show(mockClient());
      await fireEvent.press(toggle());
    });
    expect(announce).not.toHaveBeenCalled();
  });

  it("offline after reading: the switch is disabled and nothing is sent", async () => {
    const client = mockClient();
    await show(client);
    await screen.rerender(
      <ThemeProvider scheme="light">
        <AiAnswersSetting client={client} features={["ask"]} offline />
      </ThemeProvider>,
    );
    expect(toggle()).toBeDisabled();
    await userEvent.setup().press(toggle());
    expect(client.setConsent).not.toHaveBeenCalled();
  });

  it.each(Object.entries(aiAnswersSettingStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<AiAnswersSetting {...props} />, {
      ready: async () => {
        await act(async () => {});
      },
    });
  });
});
