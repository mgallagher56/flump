import type { ViewAccessDto, ViewAccessListResponse } from "@flump/api-contract";
import { act, render, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { useStopViewAccess, useViewAccess } from "../../data/viewAccess";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SCREEN_READER_SETTLE_MS } from "../../navigation/useFocusAfterDraw";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ViewAccessSection } from "./ViewAccessSection";
import type { ViewAccessSectionProps } from "./ViewAccessSection";
import {
  ENDED,
  OPEN,
  viewAccessSectionStates as states,
  WAITING,
} from "./ViewAccessSection.states";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const WEBSITE = states.nobody.website;

/** The app's wiring in small. */
function Wired({ on }: { on: boolean }) {
  return (
    <ViewAccessSection
      read={useViewAccess({ enabled: true })}
      on={on}
      stop={useStopViewAccess()}
      website={WEBSITE}
    />
  );
}

const list = (...items: Array<ViewAccessDto>) => ({ items, taxYears: [] });

/** The section on what `GET /view-access` answers. */
async function show(read: FakeRoute, { on = true, stop }: { on?: boolean; stop?: FakeRoute } = {}) {
  const api = fakeApi({
    "GET /view-access": read,
    [`POST /view-access/${OPEN.id}/stop`]: stop ?? (() => ({ success: true })),
    [`POST /view-access/${WAITING.id}/stop`]: stop ?? (() => ({ success: true })),
  });
  await render(withApi(<Wired on={on} />, api.client).ui);
  await waitFor(() => expect(api.calls).toHaveLength(1));
  return {
    user: userEvent.setup(),
    sent: () => api.calls.filter((c) => c.method !== "GET").map((c) => [c.method, c.path, c.body]),
  };
}
const drawn = (props: ViewAccessSectionProps) => (
  <ThemeProvider scheme="light">
    <ViewAccessSection {...props} />
  </ThemeProvider>
);
const draw = (props: ViewAccessSectionProps) => render(drawn(props));
/** The section after `stopped` has ended. */
const after = (stopped: ViewAccessDto | null) =>
  drawn({ ...states.nobody, stop: { ...states.nobody.stop, stopped } });
const settle = (ms: number) => act(() => jest.advanceTimersByTime(ms));
/** The section once this many reads have failed. */
const failedTimes = (failures: number) =>
  drawn({
    ...states.nobody,
    read: { ...states.nobody.read, access: list(OPEN), failed: true, failures },
  });
/** Stands in until the read is made. */
const notAsked = (_body: ViewAccessListResponse) => {};
/** Checks that a screen reader was moved once, to the view with this test id. */
const expectFocusedOnce = (testID: string) =>
  waitFor(() =>
    expect(jest.mocked(focusScreenReader).mock.calls).toEqual([
      [expect.objectContaining({ props: expect.objectContaining({ testID }) })],
    ]),
  );
const stopButton = (email: string) =>
  screen.findByRole("button", { name: `Stop access for ${email}` });

describe("ViewAccessSection", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.mocked(focusScreenReader).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it("shows nothing while the area is off and nothing was given", async () => {
    await draw({ ...states.nobody, on: false });
    expect(screen.toJSON()).toBeNull();
  });

  it("shows nothing until the list has been read", async () => {
    await draw({ ...states.nobody, read: { ...states.nobody.read, access: undefined } });
    expect(screen.toJSON()).toBeNull();
  });

  it("says who can look, until when, at what, and the days they looked", async () => {
    await show(() => list(OPEN));
    const row = within(await screen.findByTestId(`view-access-${OPEN.id}`));
    for (const words of [
      "sam@example.com",
      "An accountant",
      "They can look until 25 March 2027",
      "They first looked on 27 December 2026 and last looked on 4 January 2027.",
      "Your pay and pension payments",
      "Your budget",
      "Tax records for 2026/27",
    ]) {
      expect(row.getByText(words)).toBeOnTheScreen();
    }
  });

  it("opens the website to give or change access", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { user } = await show(() => list());
    expect(
      await screen.findByText("Nobody has view-only access to your finances."),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("link", { name: "Give or change access" }));
    expect(open).toHaveBeenCalledWith(WEBSITE.url);
  });

  it("keeps the list and Stop, and no link, while the area is off", async () => {
    await show(() => list(OPEN), { on: false });
    expect(await stopButton("sam@example.com")).toBeOnTheScreen();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stops in one press and says so, even if the list cannot be read again", async () => {
    let reads = 0;
    const { user, sent } = await show(() => (reads++ === 0 ? list(OPEN) : fail("server", 500)));
    await user.press(await stopButton("sam@example.com"));
    expect(
      await screen.findByText("Access for sam@example.com has stopped. They can no longer look."),
    ).toBeOnTheScreen();
    expect(sent()).toEqual([["POST", `/view-access/${OPEN.id}/stop`, {}]]);
    expect(screen.queryByRole("button", { name: /^Stop access/ })).toBeNull();
    expect(screen.getByText("Nobody has view-only access to your finances.")).toBeOnTheScreen();
    expect(screen.getByText("Show access that has ended (1)")).toBeOnTheScreen();
    await expectFocusedOnce("view-access-stopped");
  });

  it("moves the screen reader only once it has left the button that went, for each one stopped", async () => {
    jest.useFakeTimers();
    const { rerender } = await render(after(null));
    for (const [times, stopped] of [OPEN, WAITING].entries()) {
      await rerender(after(stopped));
      await settle(SCREEN_READER_SETTLE_MS - 1);
      expect(focusScreenReader).toHaveBeenCalledTimes(times);
      await settle(1);
      expect(focusScreenReader).toHaveBeenCalledTimes(times + 1);
    }
    // Another is being stopped before the reader has moved: it stays where the person is.
    await rerender(after(OPEN));
    await rerender(after(null));
    await settle(SCREEN_READER_SETTLE_MS);
    expect(focusScreenReader).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["moves to the section's name once the list is here", false, 1],
    ["leaves that move out once a stop is pressed", true, 0],
  ])("after Try again, %s", async (_name, stops, moves) => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const read = { ...states.nobody.read, access: list(OPEN) };
    const { rerender } = await render(drawn({ ...states.nobody, read: { ...read, failed: true } }));
    await user.press(screen.getByRole("button", { name: "Try again" }));
    if (stops) {
      await user.press(await stopButton("sam@example.com"));
    }
    await rerender(drawn({ ...states.nobody, read }));
    await settle(SCREEN_READER_SETTLE_MS - 1);
    expect(focusScreenReader).not.toHaveBeenCalled();
    await settle(1);
    expect(focusScreenReader).toHaveBeenCalledTimes(moves);
  });

  it("still says a link has stopped while the area is off and nothing is left", async () => {
    let reads = 0;
    const { user } = await show(() => (reads++ === 0 ? list(WAITING) : list()), { on: false });
    await user.press(await stopButton("jo@example.org"));
    expect(
      await screen.findByText("Access for jo@example.org has stopped. The link no longer works."),
    ).toBeOnTheScreen();
  });

  it("says that one stopped where its card was, between the others", async () => {
    await draw({
      ...states.nobody,
      read: {
        ...states.nobody.read,
        access: list(OPEN, { ...WAITING, givenAt: "2026-12-20T10:00:00.000Z" }),
      },
      stop: { ...states.nobody.stop, stopped: { ...WAITING, id: ENDED.id } },
    });
    const ids = screen
      .getAllByTestId(/^view-access-(stopped|[0-9a-f]{8}-)/)
      .map((view) => String(view.props.testID));
    expect(ids).toEqual([
      `view-access-${OPEN.id}`,
      "view-access-stopped",
      `view-access-${WAITING.id}`,
    ]);
  });

  it("says on the row when it could not be stopped", async () => {
    const { user } = await show(() => list(OPEN, WAITING), { stop: () => fail("server", 500) });
    await user.press(await stopButton("sam@example.com"));
    const row = within(screen.getByTestId(`view-access-${OPEN.id}`));
    expect(
      await row.findByText(/could not confirm that this access has stopped/),
    ).toBeOnTheScreen();
    expect(screen.getAllByText(/could not confirm that this access has stopped/)).toHaveLength(1);
  });

  it("keeps ended access folded away, with no buttons", async () => {
    const { user } = await show(() => list(ENDED));
    await screen.findByTestId("view-access");
    expect(screen.queryByText("Ended on 30 November 2026")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Show access that has ended (1)" }));
    const row = within(screen.getByTestId(`view-access-${ENDED.id}`));
    expect(row.getByText("Email address removed")).toBeOnTheScreen();
    expect(row.getByText("They could see:")).toBeOnTheScreen();
    expect(row.queryByRole("button")).toBeNull();
  });

  it.each([true, false])(
    "says when the list could not be read, and stays there while it is read again, area on: %j",
    async (on) => {
      let reads = 0;
      let answer = notAsked;
      const again = new Promise<ViewAccessListResponse>((resolve) => {
        answer = resolve;
      });
      const { user } = await show(() => (reads++ === 0 ? fail("client", 400) : again), { on });
      expect(await screen.findByText(/could not load who can look/)).toBeOnTheScreen();
      expect(screen.queryByText(/Nobody has/)).toBeNull();
      await user.press(screen.getByRole("button", { name: "Try again" }));
      expect(screen.getByRole("button", { name: "Try again" })).toBeBusy();
      expect(screen.getByText(/could not load who can look/)).toBeOnTheScreen();
      answer(list(OPEN));
      expect(await stopButton("sam@example.com")).toBeOnTheScreen();
      expect(screen.queryByText(/could not load who can look/)).toBeNull();
      await expectFocusedOnce("view-access-title");
    },
  );

  it("reads the message out when Try again fails too, once for each try", async () => {
    const { user } = await show(() => fail("client", 400));
    const again = await screen.findByRole("button", { name: "Try again" });
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockReturnValue();
    say.mockClear();
    for (const times of [1, 2]) {
      await user.press(again);
      await waitFor(() => expect(say).toHaveBeenCalledTimes(times));
      expect(say).toHaveBeenLastCalledWith(expect.stringContaining("could not load who can look"));
    }
    expect(focusScreenReader).not.toHaveBeenCalled();
  });

  it("reads nothing out for a read nobody asked for, nor once a stop is pressed", async () => {
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockReturnValue();
    const { rerender } = await render(failedTimes(1));
    // The message says itself as it appears.
    say.mockClear();
    await rerender(failedTimes(2));
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Try again" }));
    await user.press(await stopButton("sam@example.com"));
    await rerender(failedTimes(3));
    expect(say).not.toHaveBeenCalled();
  });

  it("keeps the list and says it may be old when it could not be read again", async () => {
    let reads = 0;
    const { user } = await show(
      () => (reads++ === 0 ? list(OPEN) : fail("client", 400)),
      // The answer was lost, so nobody knows whether it stopped.
      { stop: () => fail("unavailable") },
    );
    await user.press(await stopButton("sam@example.com"));
    expect(await screen.findByText(/this may be out of date/)).toBeOnTheScreen();
    expect(screen.getByText(/could not confirm that this access has stopped/)).toBeOnTheScreen();
    expect(await stopButton("sam@example.com")).toBeOnTheScreen();
  });

  it("reads a backend that has no view-only access yet as nobody", async () => {
    await show(() => fail("not-found", 404));
    expect(
      await screen.findByText("Nobody has view-only access to your finances."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(Object.entries(states))("holds at double text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<ViewAccessSection {...props} />);
  });
});
