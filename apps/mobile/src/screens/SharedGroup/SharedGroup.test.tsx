import { JoinSplitGroupRequest, OpenSplitLinkRequest } from "@flump/api-contract";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { cloneElement } from "react";
import { Alert, AppState } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { GROUP, SAM, SHARED_LISBON, TOM } from "../../data/splitCostsTestData";
import { createSplitLinkStore } from "../../device/splitLink";
import { SharedGroup } from "./SharedGroup";
import type { SharedGroupReader } from "./SharedGroup";

const TOKEN = `${"a1B2c3D4e5".repeat(4)}xyz`;
const OPEN = "POST /split-links/open";
const JOIN = "POST /split-links/join";

const mockInFront = { value: true };
jest.mock("../../navigation/screenFocus", () => ({ useScreenFocused: () => mockInFront.value }));

const guest = () => ({
  kind: "guest" as const,
  pending: false,
  error: null,
  onCreateAccount: jest.fn(),
  onSignIn: jest.fn(),
  onOpenCalculators: jest.fn(),
});
const member = (canJoin = true) => ({ kind: "member" as const, canJoin, onJoined: jest.fn() });

async function show(
  reader: SharedGroupReader,
  routes: Parameters<typeof fakeApi>[0] = {},
  { me = null, held = true }: { me?: string | null; held?: boolean } = {},
) {
  const store = createSplitLinkStore(null, () => Date.now());
  if (held) {
    store.open(TOKEN);
    store.choose(me);
  }
  const api = fakeApi({
    [OPEN]: () => SHARED_LISBON,
    "GET /features/public": () => ({ features: ["splitCosts"] }),
    ...routes,
  });
  const wayOut = { label: "Go to sign in", onPress: jest.fn() };
  const { ui, queryClient } = withApi(
    <SharedGroup reader={reader} store={store} onOpenPrivacy={jest.fn()} wayOut={wayOut} />,
    api.client,
  );
  const view = await render(ui);
  return { view, ui, api, store, wayOut, queryClient, user: userEvent.setup() };
}

/** Presses the named button of the alert that asks. */
async function answer(alert: jest.SpyInstance, label: string) {
  const buttons: Array<{ text?: string; onPress?: () => void }> =
    alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((b) => b.text === label)?.onPress?.());
}

describe("SharedGroup", () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    alert.mockRestore();
  });

  it("signed out, shows the group and offers an account, sending the secret only in the body", async () => {
    const reader = guest();
    const { api, user, queryClient } = await show(reader);
    expect(await screen.findByRole("header", { name: "Lisbon" })).toBeOnTheScreen();
    await user.press(await screen.findByRole("button", { name: "Get started" }));
    expect(reader.onCreateAccount).toHaveBeenCalledTimes(1);
    const open = api.calls.find((c) => c.path === "/split-links/open");
    expect(OpenSplitLinkRequest.safeParse(open?.body).success).toBe(true);
    expect(open?.body).toEqual({ token: TOKEN });
    expect(api.calls.map((c) => c.path).join(" ")).not.toContain(TOKEN);
    // Nor in what the queries are called.
    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey);
    expect(JSON.stringify(keys)).not.toContain(TOKEN);
  });

  it("reads a newer backend's extra fields as if they were not there", async () => {
    await show(guest(), { [OPEN]: () => ({ ...SHARED_LISBON, colour: "teal" }) });
    expect(await screen.findByRole("header", { name: "Lisbon" })).toBeOnTheScreen();
  });

  it("promises the least when it cannot tell what is open", async () => {
    jest.useFakeTimers();
    let up = false;
    const { queryClient } = await show(guest(), {
      "GET /features/public": () => (up ? { features: ["splitCosts"] } : fail("server", 503)),
    });
    await act(async () => jest.advanceTimersByTimeAsync(10_000));
    expect(screen.getByRole("header", { name: "What else Flump does" })).toBeOnTheScreen();
    expect(screen.queryByText("Start a group of your own")).toBeNull();
    // Never kept as the answer: reading the page again asks again.
    up = true;
    await act(async () => queryClient.refetchQueries());
    expect(await screen.findByText("Start a group of your own")).toBeOnTheScreen();
  });

  it("remembers the chosen name with the link", async () => {
    const { store, user, api } = await show(guest());
    await user.press(await screen.findByRole("button", { name: "Tom" }));
    expect(screen.getByText("You are looking at this as Tom.")).toBeOnTheScreen();
    expect(store.getState().link?.me).toBe(TOM);
    // Choosing is only for this phone: nothing is sent.
    expect(api.calls.filter((c) => c.path === "/split-links/open")).toHaveLength(1);
  });

  it("a link that was turned off says so, and the phone forgets it", async () => {
    const { store, user, wayOut } = await show(guest(), { [OPEN]: () => fail("not-found", 404) });
    expect(await screen.findByText("This link does not work")).toBeOnTheScreen();
    expect(store.getState()).toEqual({ link: null, gone: true });
    await user.press(screen.getByRole("button", { name: "Go to sign in" }));
    expect(wayOut.onPress).toHaveBeenCalledTimes(1);
  });

  it("with no signal says so, keeps the link, and tries again", async () => {
    jest.useFakeTimers();
    let up = false;
    const { store, user } = await show(guest(), {
      [OPEN]: () => (up ? SHARED_LISBON : fail("unavailable")),
    });
    // The read is tried twice more first, a second and then two apart (`queryClient.ts`).
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    expect(await screen.findByText("We could not load this group")).toBeOnTheScreen();
    expect(store.getState().link).not.toBeNull();
    up = true;
    await user.press(screen.getByTestId("shared-group-retry"));
    expect(await screen.findByRole("header", { name: "Lisbon" })).toBeOnTheScreen();
  });

  it("signed in, offers joining only as a chosen name, and only while the area is open", async () => {
    const { user } = await show(member());
    await screen.findByRole("header", { name: "Lisbon" });
    expect(screen.queryByTestId("shared-group-offer")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Sam" }));
    expect(screen.getByRole("button", { name: "Join this group" })).toBeOnTheScreen();
  });

  it("with the area closed to them, there is no joining", async () => {
    await show(member(false), {}, { me: SAM });
    expect(await screen.findByText("You are looking at this as Sam.")).toBeOnTheScreen();
    expect(screen.queryByTestId("shared-group-offer")).toBeNull();
  });

  it("asks first, joins as that name, forgets the link and opens the group", async () => {
    const reader = member();
    const { api, store, user } = await show(
      reader,
      { [JOIN]: () => ({ groupId: GROUP }) },
      { me: SAM },
    );
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    expect(alert).toHaveBeenCalledWith(
      "Join Lisbon as Sam?",
      expect.stringContaining("nothing else from your Flump account"),
      expect.anything(),
      expect.anything(),
    );
    await answer(alert, "Not now");
    expect(api.calls.some((c) => c.path === "/split-links/join")).toBe(false);
    await user.press(screen.getByRole("button", { name: "Join this group" }));
    await answer(alert, "Join group");
    await waitFor(() => expect(reader.onJoined).toHaveBeenCalledWith(GROUP));
    const sent = api.calls.find((c) => c.path === "/split-links/join")?.body;
    expect(JoinSplitGroupRequest.parse(sent)).toEqual({ token: TOKEN, personId: SAM });
    expect(store.getState()).toEqual({ link: null, gone: false });
  });

  it("opening the group never says on the way that the link does not work", async () => {
    const seen: Array<boolean> = [];
    const reader = member();
    const { store, user } = await show(reader, { [JOIN]: () => ({ groupId: GROUP }) }, { me: SAM });
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    store.subscribe(() => seen.push(reader.onJoined.mock.calls.length > 0));
    await answer(alert, "Join group");
    await waitFor(() => expect(store.getState().link).toBeNull());
    // The group was asked for before the link went, and the page left behind says nothing.
    expect(seen).toEqual([true]);
    expect(screen.queryByTestId("shared-group-gone")).toBeNull();
  });

  it("an answer after the reader has left takes them nowhere, and still lets the link go", async () => {
    const answered = Promise.withResolvers<{ groupId: string }>();
    const reader = member();
    const { store, user, view } = await show(
      reader,
      { [JOIN]: () => answered.promise },
      { me: SAM },
    );
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    await answer(alert, "Join group");
    await view.unmount();
    await act(async () => answered.resolve({ groupId: GROUP }));
    await waitFor(() => expect(store.getState().link).toBeNull());
    expect(reader.onJoined).not.toHaveBeenCalled();
  });

  it("an answer that finds another page on top leaves it there, and this one says where the group is", async () => {
    const answered = Promise.withResolvers<{ groupId: string }>();
    const reader = member();
    const { store, user, view, ui } = await show(
      reader,
      { [JOIN]: () => answered.promise },
      { me: SAM },
    );
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    await answer(alert, "Join group");
    mockInFront.value = false;
    await view.rerender(cloneElement(ui));
    await act(async () => store.choose(SAM));
    await act(async () => answered.resolve({ groupId: GROUP }));
    await waitFor(() => expect(store.getState().link).toBeNull());
    mockInFront.value = true;
    expect(reader.onJoined).not.toHaveBeenCalled();
    expect(screen.getByText("No shared group open")).toBeOnTheScreen();
  });

  it("coming back to the app after a week, the link has gone", async () => {
    // The test set-up has this mocked already, so it is cleared and not restored.
    const listen = jest.spyOn(AppState, "addEventListener").mockClear();
    const { store } = await show(guest());
    await screen.findByRole("header", { name: "Lisbon" });
    const later = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 8 * 24 * 60 * 60 * 1000);
    await act(async () => {
      for (const [event, listener] of listen.mock.calls) {
        if (event === "change") {
          listener("active");
        }
      }
    });
    later.mockRestore();
    expect(store.getState()).toEqual({ link: null, gone: true });
  });

  it("says why when the name goes while joining as it", async () => {
    let gone = false;
    const people = SHARED_LISBON.people.map((p) => (p.id === SAM ? { ...p, name: null } : p));
    const { user } = await show(
      member(),
      {
        [OPEN]: () => (gone ? { ...SHARED_LISBON, people } : SHARED_LISBON),
        [JOIN]: () => {
          gone = true;
          return fail("not-found", 404);
        },
      },
      { me: SAM },
    );
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    await answer(alert, "Join group");
    expect(await screen.findByTestId("shared-group-refused")).toBeOnTheScreen();
    expect(screen.queryByTestId("shared-group-offer")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Tom" }));
    expect(screen.queryByTestId("shared-group-refused")).toBeNull();
  });

  it("another link starts afresh, with no question left open from the last", async () => {
    const { store, user } = await show(member(), {}, { me: SAM });
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    expect(alert).toHaveBeenCalledTimes(1);
    const later = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 5);
    await act(async () => store.open("b".repeat(43)));
    later.mockRestore();
    await user.press(await screen.findByRole("button", { name: "Sam" }));
    expect(screen.getByRole("button", { name: "Join this group" })).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it.each([
    [() => fail("client", 409), /already has that name/],
    [() => fail("client", 409, "split_group_limit"), /as many groups as you can be/],
    [() => fail("client", 429), /Wait a little and try again/],
    [() => fail("unavailable"), /Check your connection and try again/],
  ])("a refused join says why and keeps the link (%#)", async (route, line) => {
    const reader = member();
    const { store, user } = await show(reader, { [JOIN]: route }, { me: SAM });
    await user.press(await screen.findByRole("button", { name: "Join this group" }));
    await answer(alert, "Join group");
    expect(await screen.findByText(line)).toBeOnTheScreen();
    expect(reader.onJoined).not.toHaveBeenCalled();
    expect(store.getState().link?.token).toBe(TOKEN);
    // Another name starts afresh.
    await user.press(screen.getByRole("button", { name: "Choose another name" }));
    expect(screen.queryByText(line)).toBeNull();
  });
});
