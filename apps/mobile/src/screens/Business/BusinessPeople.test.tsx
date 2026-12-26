import type { BusinessOverviewResponse } from "@flump/api-contract";
import { act, screen, userEvent } from "@testing-library/react-native";
import { Alert } from "react-native";
import {
  ACME,
  ACME_SHARED,
  NO_BUSINESS,
  PRIYA,
  SAM,
  TODAY,
  VERSION,
} from "../../data/businessTestData";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { Business } from "./Business";
import type { BusinessPageName } from "./Business";

const TOKEN = "p".repeat(43);
const EXPIRES = "2026-12-29T09:00:00.000Z";
const preview = () => ({
  business: "Acme Ltd",
  ownerName: "Alex",
  name: "Priya",
  role: "director",
});
const done = () => ({ success: true });

let held: BusinessOverviewResponse;
beforeEach(() => {
  held = ACME_SHARED;
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

async function show(routes: Parameters<typeof fakeApi>[0] = {}, page: BusinessPageName = "people") {
  const api = fakeApi({
    "GET /user-profile": () => ({ currency: "GBP" }),
    "GET /business": () => held,
    ...routes,
  });
  const tree = withApi(
    <Business
      page={page}
      offline={false}
      onRetry={jest.fn()}
      onSignOut={jest.fn()}
      onOpenPage={jest.fn()}
      webAppOrigin="https://app.example"
      now={() => new Date(`${TODAY}T12:00:00.000Z`)}
    />,
    api.client,
  );
  await renderWithSession(tree.ui, fakeApp());
  const sent = () => api.calls.filter((c) => c.method !== "GET");
  const profileReads = () => api.calls.filter((c) => c.path === "/user-profile").length;
  return { profileReads, sent, user: userEvent.setup() };
}
const at = (id: string) => screen.getByTestId(id);
const asPriya = (role: "director" | "bookkeeper" = "director"): BusinessOverviewResponse => ({
  ...ACME_SHARED,
  access: { role, memberId: PRIYA },
});

const lost = (next: BusinessOverviewResponse) => () => {
  held = next;
  return fail("unavailable");
};

describe("the people in a business", () => {
  it("lists them with what each is, and what the owner can do for each", async () => {
    await show();
    expect(await screen.findByRole("button", { name: "Alex (you), Owner" })).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Priya, Director or partner, joined 3 December 2026" }),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Hand over: Priya" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Invite: Sam" })).toBeOnTheScreen();
  });

  it("only lists them for anybody but the owner, who can leave", async () => {
    held = asPriya();
    const { sent, user } = await show({
      "POST /business/leave": () => {
        held = NO_BUSINESS;
        return done();
      },
    });
    expect(await screen.findByText("Priya (you)")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-add-person")).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Invite|Hand over)/ })).toBeNull();
    await user.press(at("business-way-out"));
    await user.press(at("business-leave-confirm"));
    expect(await screen.findByText("You have left the business")).toBeOnTheScreen();
    expect(at("business-start")).toBeOnTheScreen();
    expect(sent()).toMatchObject([{ method: "POST", path: "/business/leave" }]);
  });

  it("adds somebody, and changes them for the version shown", async () => {
    const { sent, user } = await show({
      "POST /business/people": () => ({}),
      [`PATCH /business/people/${SAM}`]: () => ({}),
    });
    await user.press(await screen.findByTestId("business-add-person"));
    await user.type(at("business-person-form-name"), "Lee");
    await user.press(at("business-person-form-submit"));
    expect(await screen.findByText("Person added")).toBeOnTheScreen();
    await user.press(at(`business-person-${SAM}`));
    await user.type(at("business-person-form-name"), "my");
    await user.press(at("business-person-form-submit"));
    expect(await screen.findByText("Person saved")).toBeOnTheScreen();
    expect(sent()).toMatchObject([
      { path: "/business/people", body: { name: "Lee", role: "director" } },
      {
        path: `/business/people/${SAM}`,
        body: { name: "Sammy", role: "bookkeeper" },
        ifMatch: expect.stringContaining(VERSION),
      },
    ]);
  });

  it("says what removing somebody who joined does, then removes them", async () => {
    const { sent, user } = await show({
      [`DELETE /business/people/${PRIYA}`]: () => {
        held = { ...ACME_SHARED, people: ACME_SHARED.people.slice(1) };
        return {};
      },
    });
    await user.press(await screen.findByTestId(`business-person-${PRIYA}`));
    await user.press(at("business-person-form-delete"));
    const [title, message, buttons] = jest.mocked(Alert.alert).mock.calls.at(-1) ?? [];
    expect(title).toBe("Remove Priya?");
    expect(message).toMatch(/^They stop seeing the business at once/);
    await act(async () => {
      buttons?.find((b) => b.text === "Remove")?.onPress?.();
    });
    expect(await screen.findByText("Person removed")).toBeOnTheScreen();
    expect(sent()).toMatchObject([{ method: "DELETE", path: `/business/people/${PRIYA}` }]);
  });

  it("makes a link and shows it while it is the open one", async () => {
    const { sent, user } = await show({
      [`POST /business/people/${SAM}/invitation`]: () => {
        held = {
          ...ACME_SHARED,
          people: ACME_SHARED.people.map((p) =>
            p.id === SAM ? { ...p, invitedUntil: EXPIRES } : p,
          ),
        };
        return { token: TOKEN, expiresAt: EXPIRES };
      },
    });
    await user.press(await screen.findByRole("button", { name: "Invite: Sam" }));
    await user.press(at("business-invite-make"));
    expect(await screen.findByTestId("business-invite-share")).toBeOnTheScreen();
    expect(sent()).toMatchObject([{ path: `/business/people/${SAM}/invitation`, body: {} }]);
  });

  it("hands over once the person has signed in again, when it is too long ago", async () => {
    let tooOld = true;
    const { user } = await show({
      [`POST /business/people/${PRIYA}/hand-over`]: () => {
        if (tooOld) {
          return fail("forbidden", 403, "recent_login_required");
        }
        held = asPriya();
        return done();
      },
    });
    await user.press(await screen.findByRole("button", { name: "Hand over: Priya" }));
    await user.press(at("business-hand-over-confirm"));
    await user.press(await screen.findByRole("button", { name: "Sign in again" }));
    expect(
      await screen.findByText('You signed in again. Select "Hand over" to finish.'),
    ).toBeOnTheScreen();
    tooOld = false;
    await user.press(at("business-hand-over-confirm"));
    expect(await screen.findByText("Business handed over")).toBeOnTheScreen();
  });

  it("closes the business by the name the owner was shown", async () => {
    const { sent, user } = await show({
      "POST /business/close": () => {
        held = NO_BUSINESS;
        return done();
      },
    });
    await user.press(await screen.findByTestId("business-way-out"));
    await user.type(at("business-close-phrase-field"), "CLOSE");
    await user.press(at("business-close-phrase-confirm"));
    expect(await screen.findByText("Business closed")).toBeOnTheScreen();
    expect(sent()).toMatchObject([{ path: "/business/close", body: { name: "Acme Ltd" } }]);
  });

  it("saves the owner's own name beside the business's", async () => {
    const { sent, user } = await show({ "PUT /business": () => ({}) });
    await user.press(await screen.findByTestId("business-person-owner"));
    await user.type(at("owner-name-form-name"), "a");
    await user.press(at("owner-name-form-submit"));
    expect(await screen.findByText("Name saved")).toBeOnTheScreen();
    expect(sent()[0]?.body).toEqual({ name: "Acme Ltd", ownerName: "Alexa" });
  });
});

describe("when an answer is lost, or the business changed somewhere else", () => {
  it("asks the owner for their own name before a hand-over", async () => {
    held = {
      ...ACME_SHARED,
      business: ACME_SHARED.business && { ...ACME_SHARED.business, ownerName: null },
    };
    const { sent, user } = await show();
    await user.press(await screen.findByRole("button", { name: "Hand over: Priya" }));
    expect(at("owner-name-form-name")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-hand-over")).toBeNull();
    expect(sent()).toEqual([]);
  });

  it("says that it was handed over, and not that the new owner was removed", async () => {
    const { user } = await show({
      [`POST /business/people/${PRIYA}/hand-over`]: lost({
        ...asPriya(),
        people: ACME_SHARED.people.slice(1),
        access: { role: "director", memberId: SAM },
      }),
    });
    await user.press(await screen.findByRole("button", { name: "Hand over: Priya" }));
    await user.press(at("business-hand-over-confirm"));
    expect(await screen.findByText("Business handed over")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-gone")).toBeNull();
  });

  it("says that they left", async () => {
    held = asPriya();
    const { user } = await show({ "POST /business/leave": lost(NO_BUSINESS) });
    await user.press(await screen.findByTestId("business-way-out"));
    await user.press(at("business-leave-confirm"));
    expect(await screen.findByText("You have left the business")).toBeOnTheScreen();
  });

  it("says that it was closed", async () => {
    const { user } = await show({ "POST /business/close": lost(NO_BUSINESS) });
    await user.press(await screen.findByTestId("business-way-out"));
    await user.type(at("business-close-phrase-field"), "CLOSE");
    await user.press(at("business-close-phrase-confirm"));
    expect(await screen.findByText("Business closed")).toBeOnTheScreen();
  });

  it("says why an owner's change was refused once somebody else is the owner", async () => {
    const { user } = await show({
      [`PATCH /business/people/${SAM}`]: () => {
        held = asPriya();
        return fail("forbidden", 403, "forbidden");
      },
    });
    await user.press(await screen.findByTestId(`business-person-${SAM}`));
    await user.press(at("business-person-form-submit"));
    expect(await screen.findByText(/^Your part in this business has changed/)).toBeOnTheScreen();
    expect(screen.queryByTestId("business-add-person")).toBeNull();
  });

  it("never starts a business from the rename of somebody who was removed", async () => {
    held = asPriya();
    const { sent, user } = await show(
      {
        "PUT /business": () => {
          held = NO_BUSINESS;
          return fail("client", 412);
        },
      },
      "home",
    );
    await user.press(await screen.findByTestId("business-edit-name"));
    await user.press(at("business-name-form-submit"));
    expect(await screen.findByText(/^You are no longer in that business/)).toBeOnTheScreen();
    expect(screen.queryByTestId("business-name-form")).toBeNull();
    expect(sent()).toHaveLength(1);
  });

  it("asks again about the name it has now when it was renamed before it was closed", async () => {
    const { user } = await show({
      "POST /business/close": () => {
        held = {
          ...ACME_SHARED,
          business: ACME_SHARED.business && { ...ACME_SHARED.business, name: "Acme Group" },
        };
        return fail("client", 409);
      },
    });
    await user.press(await screen.findByTestId("business-way-out"));
    expect(screen.getByRole("header", { name: "Close Acme Ltd?" })).toBeOnTheScreen();
    await user.type(at("business-close-phrase-field"), "CLOSE");
    await user.press(at("business-close-phrase-confirm"));
    expect(await screen.findByRole("header", { name: "Close Acme Group?" })).toBeOnTheScreen();
    expect(at("business-close-error")).toBeOnTheScreen();
  });

  it("keeps somebody who has left, with nothing to remove", async () => {
    held = {
      ...ACME_SHARED,
      people: ACME_SHARED.people.map((p) =>
        p.id === PRIYA ? { ...p, joinedAt: null, left: true } : p,
      ),
    };
    const { user } = await show();
    await user.press(await screen.findByTestId(`business-person-${PRIYA}`));
    expect(at("business-person-form-submit")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-person-form-delete")).toBeNull();
  });
});

describe("joining a business", () => {
  const link = `https://app.example/business/join/${TOKEN}`;
  beforeEach(() => {
    held = NO_BUSINESS;
  });

  it("checks a pasted link, joins and opens the business", async () => {
    const { profileReads, sent, user } = await show(
      {
        "POST /business/invitations/preview": preview,
        "POST /business/invitations/accept": () => {
          held = asPriya();
          return done();
        },
      },
      "home",
    );
    await user.press(await screen.findByTestId("business-join-open"));
    await user.type(at("business-join-link"), link);
    await user.press(at("business-join-check"));
    await user.press(await screen.findByTestId("business-join-accept"));
    expect(await screen.findByText("You have joined the business")).toBeOnTheScreen();
    expect(at("business-year")).toBeOnTheScreen();
    expect(profileReads()).toBe(2);
    expect(sent().map((c) => c.body)).toEqual([{ token: TOKEN }, { token: TOKEN }]);
  });

  it.each([
    ["an answer that was lost", () => asPriya(), "You have joined the business"],
    ["a failure", () => NO_BUSINESS, "We could not join you to the business. Try again later."],
  ])("says what became of it after %s", async (_name, after, line) => {
    const { user } = await show(
      {
        "POST /business/invitations/preview": preview,
        "POST /business/invitations/accept": () => {
          held = after();
          return fail("unavailable");
        },
      },
      "home",
    );
    await user.press(await screen.findByTestId("business-join-open"));
    await user.type(at("business-join-link"), link);
    await user.press(at("business-join-check"));
    await user.press(await screen.findByTestId("business-join-accept"));
    expect(await screen.findByText(line)).toBeOnTheScreen();
  });

  it.each([
    ["not a link", "https://app.example/plus/join/x", 200, /^That is not a link to a business/],
    ["one that cannot be used", link, 410, /^This link cannot be used\./],
    ["somebody with a business already", link, 409, /^You already have a business\./],
    ["a failure", link, 503, /^We could not check this link\./],
  ])("says why for %s", async (_name, pasted, status, line) => {
    const { user } = await show(
      { "POST /business/invitations/preview": () => fail("client", status) },
      "home",
    );
    await user.press(await screen.findByTestId("business-join-open"));
    await user.type(at("business-join-link"), pasted);
    await user.press(at("business-join-check"));
    expect(await screen.findByText(line)).toBeOnTheScreen();
  });
});

describe("a business with several people", () => {
  it("shows what each is owed, and marks one person's as paid back", async () => {
    const { sent, user } = await show({ "POST /business/payments/repaid": () => ({}) }, "home");
    expect(await screen.findByLabelText("1 payment you made, £4.80")).toBeOnTheScreen();
    expect(screen.getByLabelText("1 payment Priya made, £103.40")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Mark as paid back to Priya" }));
    expect(at("business-repay-form-owed")).toHaveTextContent("£103.40 for 1 payment");
    await user.press(at("business-repay-form-submit"));
    expect(await screen.findByText("Marked as paid back")).toBeOnTheScreen();
    const priyas = ACME_SHARED.payments.filter((p) => p.paidByMemberId === PRIYA);
    expect(sent()[0]?.body).toMatchObject({ paymentIds: priyas.map((p) => p.id), total: 103.4 });
  });

  it("writes its amounts in the owner's currency, and lets a bookkeeper rename nothing", async () => {
    held = { ...asPriya("bookkeeper"), currency: "EUR" };
    await show({}, "home");
    expect(await screen.findByLabelText("1 payment you made, €103.40")).toBeOnTheScreen();
    expect(screen.queryByTestId("business-edit-name")).toBeNull();
  });

  it("reads a business from a backend that had only an owner", async () => {
    const { people, access, currency, ...older } = ACME;
    expect([people, access, currency]).toEqual([[], { role: "owner", memberId: null }, "GBP"]);
    await show({ "GET /business": () => older });
    expect(await screen.findByTestId("business-add-person")).toBeOnTheScreen();
  });
});
