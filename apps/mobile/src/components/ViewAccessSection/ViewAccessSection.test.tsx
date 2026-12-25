import type { ViewAccessDto } from "@flump/api-contract";
import { render, screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { Linking } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { useStopViewAccess, useViewAccess } from "../../data/viewAccess";
import { focusScreenReader } from "../../device/focusScreenReader";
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
  const { data, isError, isFetching, refetch } = useViewAccess({ enabled: true });
  return (
    <ViewAccessSection
      access={data}
      failed={isError}
      retrying={isFetching}
      onRetry={() => void refetch()}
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
const draw = (props: ViewAccessSectionProps) =>
  render(
    <ThemeProvider scheme="light">
      <ViewAccessSection {...props} />
    </ThemeProvider>,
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
    await draw({ ...states.nobody, access: undefined });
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
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
  });

  it("still says a link has stopped while the area is off and nothing is left", async () => {
    let reads = 0;
    const { user } = await show(() => (reads++ === 0 ? list(WAITING) : list()), { on: false });
    await user.press(await stopButton("jo@example.org"));
    expect(
      await screen.findByText("Access for jo@example.org has stopped. The link no longer works."),
    ).toBeOnTheScreen();
  });

  it("says on the row when it could not be stopped", async () => {
    const { user } = await show(() => list(OPEN, WAITING), { stop: () => fail("server", 500) });
    await user.press(await stopButton("sam@example.com"));
    const row = within(screen.getByTestId(`view-access-${OPEN.id}`));
    expect(await row.findByText(/We could not stop this access/)).toBeOnTheScreen();
    expect(screen.getAllByText(/We could not stop this access/)).toHaveLength(1);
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
    "says when the list could not be read, and reads it again, with the area on: %j",
    async (on) => {
      let reads = 0;
      const { user } = await show(() => (reads++ === 0 ? fail("client", 400) : list(OPEN)), { on });
      expect(await screen.findByText(/could not load who can look/)).toBeOnTheScreen();
      expect(screen.queryByText(/Nobody has/)).toBeNull();
      await user.press(screen.getByRole("button", { name: "Try again" }));
      expect(await stopButton("sam@example.com")).toBeOnTheScreen();
      expect(screen.queryByText(/could not load who can look/)).toBeNull();
      expect(focusScreenReader).toHaveBeenCalledTimes(1);
    },
  );

  it.each(Object.entries(states))("holds at double text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<ViewAccessSection {...props} />);
  });
});
