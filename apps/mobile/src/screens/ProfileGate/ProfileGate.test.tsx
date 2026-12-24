import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Text } from "../../components/Text/Text";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { household, routes } from "../../features/check-in/checkInTestData";
import { ProfileGate } from "./ProfileGate";

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

async function open(profile?: FakeRoute, offline = false) {
  const api = fakeApi(routes(household([]), profile && { "GET /user-profile": profile }));
  const gate = (
    <ProfileGate
      offline={offline}
      onRetry={jest.fn()}
      onSignOut={jest.fn()}
      marketingOrigin="https://m.test.invalid"
      testID="gate"
    >
      {(read) => <Text testID="page">{read.country}</Text>}
    </ProfileGate>
  );
  await render(withApi(gate, api.client).ui);
  await settle();
  return api;
}

describe("ProfileGate", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("shows the page with the profile once it is read", async () => {
    await open();
    expect(screen.getByTestId("page")).toBeOnTheScreen();
  });

  it("shows nothing for 200 ms while loading, then a placeholder", async () => {
    await open(() => new Promise(() => {}));
    expect(screen.queryByTestId("gate-loading")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(250));
    expect(screen.getByTestId("gate-loading")).toBeOnTheScreen();
  });

  it("a failed read says so, and Try again reads again", async () => {
    const h = household([]);
    let down = true;
    await open(() => (down ? fail("server", 503) : h.profile));
    await act(async () => jest.advanceTimersByTimeAsync(60_000));
    expect(screen.getByTestId("gate-error")).toBeOnTheScreen();
    down = false;
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByTestId("gate-retry"));
    await settle();
    expect(screen.getByTestId("page")).toBeOnTheScreen();
  });

  it("asks for the terms, or for set-up, before the page", async () => {
    await open(() => fail("forbidden", 403, "terms_not_accepted"));
    expect(screen.getByTestId("terms-required")).toBeOnTheScreen();
    await screen.unmount();
    await open(() => undefined);
    expect(screen.getByTestId("not-set-up-open")).toBeOnTheScreen();
  });

  it("asks for set-up until it is left, then shows the page", async () => {
    const { profile } = household([]);
    await open(() => ({ ...profile, onboardingCompleted: false, introsSeen: ["tour"] }));
    expect(screen.getByTestId("not-set-up-open")).toBeOnTheScreen();
    await screen.unmount();
    await open(() => ({
      ...profile,
      onboardingCompleted: false,
      introsSeen: ["tour", "setup"],
    }));
    expect(screen.getByTestId("page")).toBeOnTheScreen();
  });

  it("restored offline, reads nothing and says so", async () => {
    const api = await open(undefined, true);
    expect(screen.getByText("Try again")).toBeOnTheScreen();
    expect(api.request).not.toHaveBeenCalled();
  });
});
