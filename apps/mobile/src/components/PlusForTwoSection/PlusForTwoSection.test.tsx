import type { PlusSharingResponse } from "@flump/api-contract";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Alert, Share } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";
import { usePlusSharing, usePlusSharingWrites } from "../../data/plusSharing";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { PlusForTwoSection } from "./PlusForTwoSection";
import { plusForTwoSectionStates as states } from "./PlusForTwoSection.states";

const ORIGIN = "https://app.example";
const TOKEN = "p".repeat(43);
const EXPIRES = "2027-01-16T10:00:00.000Z";
const NOTHING = states.pasteALink.sharing;
const PAYS: PlusSharingResponse = { ...NOTHING, paysForTwo: true };

/** The app's wiring in small. */
function Wired({ onSale }: { onSale: boolean }) {
  const sharing = usePlusSharing({ enabled: true });
  const writes = usePlusSharingWrites();
  return sharing.data ? (
    <PlusForTwoSection
      sharing={sharing.data}
      onSale={onSale}
      writes={writes}
      webAppOrigin={ORIGIN}
    />
  ) : null;
}

/** Each read after the first answers `after`. */
async function show(
  first: PlusSharingResponse,
  routes: Record<string, FakeRoute> = {},
  { after = first, onSale = true }: { after?: PlusSharingResponse; onSale?: boolean } = {},
) {
  let reads = 0;
  const api = fakeApi({ "GET /plus-sharing": () => (reads++ === 0 ? first : after), ...routes });
  await render(withApi(<Wired onSale={onSale} />, api.client).ui);
  await screen.findByTestId("plus-for-two");
  return {
    user: userEvent.setup(),
    sent: () => api.calls.filter((c) => c.method !== "GET").map((c) => [c.method, c.path, c.body]),
  };
}

const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.press(screen.getByRole("button", { name }));

/** Answers the phone's own "are you sure" with its last button, the one that goes ahead. */
const confirm = () =>
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.at(-1)?.onPress?.();
  });

describe("PlusForTwoSection", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  it("makes a link and passes it on with the phone's share sheet", async () => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    const { user, sent } = await show(
      PAYS,
      {
        "POST /plus-sharing/invitations": () => ({ token: TOKEN, expiresAt: EXPIRES }),
      },
      { after: { ...PAYS, invitation: { expiresAt: EXPIRES } } },
    );
    await press(user, "Make a link");
    expect(await screen.findByText(/stops working on 16 January 2027/)).toBeOnTheScreen();
    await press(user, "Share link");
    expect(share).toHaveBeenCalledWith({ message: `${ORIGIN}/plus/join/${TOKEN}` });
    expect(sent()).toEqual([["POST", "/plus-sharing/invitations", {}]]);
  });

  it("says plainly when a link could not be made", async () => {
    const { user } = await show(PAYS, {
      "POST /plus-sharing/invitations": () => fail("server", 500),
    });
    await press(user, "Make a link");
    expect(await screen.findByText(/We could not make a link/)).toBeOnTheScreen();
  });

  it("keeps a link just made when cancelling it fails, so it can still be passed on", async () => {
    const { user } = await show(
      PAYS,
      {
        "POST /plus-sharing/invitations": () => ({ token: TOKEN, expiresAt: EXPIRES }),
        "DELETE /plus-sharing/invitations": () => fail("server", 500),
      },
      { after: { ...PAYS, invitation: { expiresAt: EXPIRES } } },
    );
    await press(user, "Make a link");
    await user.press(await screen.findByRole("button", { name: "Cancel link" }));
    expect(await screen.findByTestId("plus-for-two-problem")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Share link" })).toBeOnTheScreen();
  });

  it("does not offer a link made here once it is no longer the open one", async () => {
    const section = <PlusForTwoSection {...states.linkMade} sharing={states.nobodyYet.sharing} />;
    await render(withApi(section, fakeApi({}).client).ui);
    expect(screen.queryByRole("button", { name: "Share link" })).toBeNull();
    expect(screen.getByRole("button", { name: "Make a link" })).toBeOnTheScreen();
  });

  it("says when the plan for two has ended, and still takes a pasted link", async () => {
    await show(states.planEnded.sharing);
    expect(screen.getByText("Your plan for two has ended.")).toBeOnTheScreen();
    expect(screen.queryByText(/You pay\./)).toBeNull();
    expect(screen.getByTestId("plus-for-two-link")).toBeOnTheScreen();
  });

  it.each([
    ["remove", states.placeTaken.sharing, "Remove them"],
    ["leave", states.paidForByOther.sharing, "Leave their plan"],
  ])("says when a %s failed", async (kind, sharing, button) => {
    confirm();
    const { user } = await show(sharing, {
      [`POST /plus-sharing/${kind}`]: () => fail("server", 500),
    });
    await press(user, button);
    expect(await screen.findByTestId("plus-for-two-problem")).toBeOnTheScreen();
  });

  it("while the plan is not on sale, makes no link but still cancels an open one", async () => {
    const { user, sent } = await show(
      { ...PAYS, invitation: { expiresAt: EXPIRES } },
      { "DELETE /plus-sharing/invitations": () => ({ success: true }) },
      { onSale: false },
    );
    expect(screen.queryByRole("button", { name: /Make a/ })).toBeNull();
    await press(user, "Cancel link");
    await waitFor(() =>
      expect(sent()[0]?.slice(0, 2)).toEqual(["DELETE", "/plus-sharing/invitations"]),
    );
  });

  it("removes the other person after one check, then says when their place ends", async () => {
    confirm();
    const taken = { joinedAt: "2027-01-03T10:00:00.000Z", endsAt: null };
    const { user, sent } = await show(
      { ...PAYS, secondPerson: taken },
      { "POST /plus-sharing/remove": () => ({ success: true }) },
      { after: { ...PAYS, secondPerson: { ...taken, endsAt: EXPIRES } }, onSale: false },
    );
    expect(screen.getByText(/since 3 January 2027/)).toBeOnTheScreen();
    await press(user, "Remove them");
    expect(await screen.findByText(/ends on 16 January 2027/)).toBeOnTheScreen();
    expect(sent()).toEqual([["POST", "/plus-sharing/remove", {}]]);
  });

  it("lets the second person leave, even while the plan is not on sale", async () => {
    confirm();
    const { user, sent } = await show(
      { ...NOTHING, paidForByOther: { endsAt: null } },
      { "POST /plus-sharing/leave": () => ({ success: true }) },
      { after: NOTHING, onSale: false },
    );
    await press(user, "Leave their plan");
    await waitFor(() => expect(screen.queryByTestId("plus-for-two")).toBeNull());
    expect(sent()).toEqual([["POST", "/plus-sharing/leave", {}]]);
  });

  it("checks a pasted link, says what it does, then accepts it", async () => {
    const { user, sent } = await show(
      NOTHING,
      {
        "POST /plus-sharing/invitations/preview": () => ({ hasOwnPlus: true }),
        "POST /plus-sharing/invitations/accept": () => ({ status: "joined" }),
      },
      { after: { ...NOTHING, paidForByOther: { endsAt: null } } },
    );
    await user.type(screen.getByTestId("plus-for-two-link"), `${ORIGIN}/plus/join/${TOKEN} `);
    await press(user, "Check link");
    expect(await screen.findByText(/you pay nothing/)).toBeOnTheScreen();
    expect(screen.getByText(/Joining does not cancel it/)).toBeOnTheScreen();
    await press(user, "Get Flump Plus");
    expect(await screen.findByTestId("plus-for-two-member")).toBeOnTheScreen();
    expect(sent()).toEqual([
      ["POST", "/plus-sharing/invitations/preview", { token: TOKEN }],
      ["POST", "/plus-sharing/invitations/accept", { token: TOKEN }],
    ]);
  });

  it("sends nothing for text that is not a link", async () => {
    const { user, sent } = await show(NOTHING);
    await user.type(screen.getByTestId("plus-for-two-link"), `${ORIGIN}/plus/join/short`);
    await press(user, "Check link");
    expect(await screen.findByText(/That is not a link to a plan for two/)).toBeOnTheScreen();
    expect(sent()).toEqual([]);
  });

  it.each([
    [410, "This link cannot be used."],
    [409, "Somebody already pays for you."],
    [429, "We could not check this link."],
  ])("a %s says %s", async (status, words) => {
    const { user } = await show(NOTHING, {
      "POST /plus-sharing/invitations/preview": () => fail("client", status),
    });
    await user.type(screen.getByTestId("plus-for-two-link"), `${ORIGIN}/plus/join/${TOKEN}`);
    await press(user, "Check link");
    expect(await screen.findByText(new RegExp(words))).toBeOnTheScreen();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<PlusForTwoSection {...props} />);
  });
});
