import { useQueryClient } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { Text } from "../components/Text/Text";
import { keptProfileEdit, memoryOutboxDevice } from "../testing/outboxDevice";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { fail, fakeApi, SessionData, sessionCache, testQueryClient, withApi } from "./fakeApi";
import type { FakeRoute } from "./fakeApi";
import { OutboxProvider } from "./OutboxProvider";
import {
  AppProfile,
  fetchUserEmail,
  parseOnboardingProfile,
  patchChecklist,
  patchProfile,
  profileFullName,
  useChecklistMutations,
  useProfile,
  useSaveProfile,
  useUserEmail,
} from "./profile";
import type { ChecklistMutations, SaveProfile } from "./profile";
import { queryKeys } from "./queryKeys";

const UPDATED_AT = "2026-11-20T09:15:00.000Z";

/** The person who signs in on the phone after the one whose save is still going. */
const NEXT_PERSON = { firstName: "Next", updatedAt: UPDATED_AT };

describe("patchProfile", () => {
  it("sends a PATCH with the body as given and If-Match from updatedAt, as web does", async () => {
    const api = fakeApi({
      "PATCH /user-profile": () => ({ netWorthCountsProperty: false, updatedAt: UPDATED_AT }),
    });
    const saved = await patchProfile(
      api.client,
      { netWorthCountsProperty: false },
      "2026-11-19T08:00:00Z",
    );
    expect(api.calls).toEqual([
      {
        method: "PATCH",
        path: "/user-profile",
        body: { netWorthCountsProperty: false },
        // etagFor: the instant as an ISO string, in quotes.
        ifMatch: '"2026-11-19T08:00:00.000Z"',
      },
    ]);
    expect(saved).toEqual({ netWorthCountsProperty: false, updatedAt: UPDATED_AT });
  });

  it.each([
    ["absent", undefined],
    ["null", null],
    ["not a date", "yesterday"],
  ])("sends no If-Match when updatedAt is %s (an older backend)", async (_name, updatedAt) => {
    const api = fakeApi({ "PATCH /user-profile": () => ({}) });
    await patchProfile(api.client, { checkInDay: 12 }, updatedAt);
    expect(api.calls[0]).toEqual({
      method: "PATCH",
      path: "/user-profile",
      body: { checkInDay: 12 },
    });
    expect(api.calls[0]).not.toHaveProperty("ifMatch");
  });

  it("sends back a chart on Home of a kind this app does not know, for the backend to check", async () => {
    // A newer backend: the fake one checks a body against this app's own contract.
    const request = jest.fn().mockResolvedValue({});
    const api = { ...fakeApi({}).client, request };
    const homeCharts = [{ id: "a", type: "later", spokes: 5 }];
    await patchProfile(api, { homeCharts, checkInDay: 12 }, UPDATED_AT);
    await patchProfile(api, { homeCharts: null }, UPDATED_AT);
    expect(request.mock.calls).toMatchObject([
      ["/user-profile", { body: { homeCharts, checkInDay: 12 } }],
      ["/user-profile", { body: { homeCharts: null } }],
    ]);
  });

  it("refuses a body the strict contract refuses, before any request", async () => {
    const api = fakeApi({ "PATCH /user-profile": () => ({}) });
    await expect(patchProfile(api.client, { checkInDay: 32 }, UPDATED_AT)).rejects.toThrow();
    await expect(
      patchProfile(api.client, { notAField: true } as never, UPDATED_AT),
    ).rejects.toThrow();
    await expect(
      patchProfile(api.client, { phoneTabs: ["accounts", "accounts", "budget"] }, UPDATED_AT),
    ).rejects.toThrow();
    await expect(
      patchProfile(api.client, { phoneTabs: ["accounts", "budget"] }, UPDATED_AT),
    ).rejects.toThrow();
    expect(api.request).not.toHaveBeenCalled();
  });

  it("sends phoneTabs picks and null for the default tabs", async () => {
    const api = fakeApi({ "PATCH /user-profile": () => ({}) });
    await patchProfile(api.client, { phoneTabs: ["debt", "pension", "mortgage"] }, UPDATED_AT);
    await patchProfile(api.client, { phoneTabs: null }, UPDATED_AT);
    expect(api.calls.map((c) => c.body)).toEqual([
      { phoneTabs: ["debt", "pension", "mortgage"] },
      { phoneTabs: null },
    ]);
  });

  it("sends quickActions picks in order, an empty pick, and null for the default actions", async () => {
    const api = fakeApi({ "PATCH /user-profile": () => ({}) });
    await patchProfile(api.client, { quickActions: ["checkIn", "addDebt"] }, UPDATED_AT);
    await patchProfile(api.client, { quickActions: [] }, UPDATED_AT);
    await patchProfile(api.client, { quickActions: null }, UPDATED_AT);
    expect(api.calls.map((c) => c.body)).toEqual([
      { quickActions: ["checkIn", "addDebt"] },
      { quickActions: [] },
      { quickActions: null },
    ]);
    // Each carries If-Match from the version last read (etagFor: the instant in quotes).
    const ifMatch = (api.calls as Array<{ ifMatch?: string }>).map((c) => c.ifMatch);
    expect(ifMatch).toEqual(Array(3).fill('"2026-11-20T09:15:00.000Z"'));
  });

  it("refuses five quick actions, before any request", async () => {
    const api = fakeApi({ "PATCH /user-profile": () => ({}) });
    await expect(
      patchProfile(
        api.client,
        { quickActions: ["addAccount", "addExpense", "logWork", "checkIn", "addDebt"] },
        UPDATED_AT,
      ),
    ).rejects.toThrow();
    expect(api.request).not.toHaveBeenCalled();
  });
});

describe("the profile pick", () => {
  it("lets every field be absent (an older backend) and keeps unknown fields (a newer one)", () => {
    expect(AppProfile.parse({})).toEqual({});
    expect(AppProfile.parse({ firstName: "Sam", fieldFromALaterBackend: 1 })).toEqual({
      firstName: "Sam",
      fieldFromALaterBackend: 1,
    });
    expect(AppProfile.parse({ phoneTabs: null })).toEqual({ phoneTabs: null });
    expect(AppProfile.parse({ phoneTabs: ["debt", "pension", "mortgage"] })).toEqual({
      phoneTabs: ["debt", "pension", "mortgage"],
    });
    expect(AppProfile.parse({ quickActions: null })).toEqual({ quickActions: null });
    expect(AppProfile.parse({ quickActions: ["checkIn"] })).toEqual({ quickActions: ["checkIn"] });
    expect(AppProfile.parse({ yourYearHidden: ["own"] })).toEqual({ yourYearHidden: ["own"] });
    expect(AppProfile.parse({ yearStartMonth: 4 })).toEqual({ yearStartMonth: 4 });
  });

  it("refuses a field of the wrong type, so a broken answer is out of step", () => {
    expect(AppProfile.safeParse({ enabledPages: "tax" }).success).toBe(false);
    expect(AppProfile.safeParse({ phoneTabs: "tax" }).success).toBe(false);
    expect(AppProfile.safeParse({ quickActions: "checkIn" }).success).toBe(false);
  });
});

/** The profile query switched off, as restored offline. */
function Off() {
  const profile = useProfile({ enabled: false });
  return <Text>{profile.status}</Text>;
}

/** Mounts the profile query and hands the save function out. */
function Harness({ onSave }: { onSave(save: SaveProfile): void }) {
  const profile = useProfile();
  const save = useSaveProfile();
  useEffect(() => onSave(save), [onSave, save]);
  return <Text testID="counts">{String(profile.data?.netWorthCountsProperty)}</Text>;
}

async function mounted(routes: Parameters<typeof fakeApi>[0]) {
  const api = fakeApi(routes);
  let save: SaveProfile | undefined;
  const { ui, queryClient } = withApi(<Harness onSave={(s) => (save = s)} />, api.client);
  await render(ui);
  await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("true"));
  if (!save) {
    throw new Error("no save function");
  }
  return { api, save, queryClient };
}

/** Stands in for a request's answer until the request is made. */
const noAnswerYet = (_answer: () => object) => undefined;

/**
 * A request Flump answers only when the test calls `answer`, with a body or a `fail`. Requests
 * after the first answer at once with `then`.
 */
function heldRequest(then: FakeRoute = () => ({ updatedAt: "2026-11-21T10:00:00.000Z" })) {
  const held = { answer: noAnswerYet, asked: 0 };
  const route: FakeRoute = (body) => {
    held.asked += 1;
    if (held.asked > 1) {
      return then(body);
    }
    return new Promise((resolve, reject) => {
      held.answer = (answer) => {
        try {
          resolve(answer());
        } catch (error) {
          reject(error);
        }
      };
    });
  };
  return { held, route };
}

/** The outbox beside the session's cache, as `DataLayer` in `app/_layout.tsx` puts it. */
function SessionOutbox({
  phone,
  api,
  children,
}: {
  phone: ReturnType<typeof memoryOutboxDevice>;
  api: ReturnType<typeof fakeApi>["client"];
  children: ReactNode;
}) {
  return (
    <OutboxProvider device={phone.device} api={api} queryClient={useQueryClient()} offline={false}>
      {children}
    </OutboxProvider>
  );
}

/**
 * The profile in a signed-in session, as `DataLayer` gives it: a cache for each session, and the
 * outbox beside it when `phone` is given. `signInNext` signs the person out and the next one in,
 * whose profile is `NEXT_PERSON`; `seen.current` is the cache of the moment.
 */
async function inSession(
  routes: Parameters<typeof fakeApi>[0],
  phone?: ReturnType<typeof memoryOutboxDevice>,
) {
  const api = fakeApi(routes);
  const seen = sessionCache();
  let save: SaveProfile | undefined;
  const app = (signedIn: boolean, showing: boolean) => {
    const shown = showing ? <Harness onSave={(s) => (save = s)} /> : null;
    return (
      <ThemeProvider scheme="light">
        <SessionData signedIn={signedIn} client={api.client} seen={seen}>
          {phone ? (
            <SessionOutbox phone={phone} api={api.client}>
              {shown}
            </SessionOutbox>
          ) : (
            shown
          )}
        </SessionData>
      </ThemeProvider>
    );
  };
  const view = await render(app(true, true));
  await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("true"));
  if (!save) {
    throw new Error("no save function");
  }
  const signInNext = async () => {
    await view.rerender(app(false, false));
    await view.rerender(app(true, false));
    seen.current.setQueryData(queryKeys.userProfile(), NEXT_PERSON);
  };
  return { api, save, seen, signInNext };
}

const patches = (api: ReturnType<typeof fakeApi>) =>
  api.calls.filter((call) => call.method === "PATCH");

describe("useSaveProfile", () => {
  it("writes the answer into the one profile query, keeping fields the answer leaves out", async () => {
    const { save, queryClient } = await mounted({
      "GET /user-profile": () => ({
        netWorthCountsProperty: true,
        checkInDay: 3,
        updatedAt: UPDATED_AT,
      }),
      "PATCH /user-profile": () => ({
        netWorthCountsProperty: false,
        updatedAt: "2026-11-21T10:00:00.000Z",
      }),
    });
    let result: string | undefined;
    await act(async () => {
      result = await save({ netWorthCountsProperty: false });
    });
    expect(result).toBe("saved");
    expect(queryClient.getQueryData(queryKeys.userProfile())).toEqual({
      netWorthCountsProperty: false,
      checkInDay: 3,
      updatedAt: "2026-11-21T10:00:00.000Z",
    });
    await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("false"));
  });

  it("lets go of a save the person signed out during: the next person's profile is left alone", async () => {
    const { held, route } = heldRequest();
    const { api, save, seen, signInNext } = await inSession({
      "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
      "PATCH /user-profile": route,
    });
    let saving: Promise<Array<string>> = Promise.resolve([]);
    await act(async () => {
      // The second waits behind the first.
      saving = Promise.all([save({ firstName: "Old" }), save({ lastName: "Person" })]);
    });
    await waitFor(() => expect(patches(api)).toHaveLength(1));
    // The person signs out, and the next one signs in, before Flump answers the first.
    await signInNext();
    let results: Array<string> = [];
    await act(async () => {
      held.answer(() => ({ firstName: "Old", updatedAt: "2026-11-21T10:00:00.000Z" }));
      results = await saving;
    });
    // The second is never sent: it would go with the next person's sign-in.
    expect(results[1]).toBe("failed");
    expect(patches(api)).toHaveLength(1);
    expect(seen.current.getQueryData(queryKeys.userProfile())).toEqual(NEXT_PERSON);
  });

  it("does not try the pay again from this month for a person who has signed out", async () => {
    const { held, route } = heldRequest();
    const { api, save, seen, signInNext } = await inSession({
      "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
      "PATCH /user-profile": route,
    });
    let saving: Promise<string> = Promise.resolve("");
    await act(async () => {
      saving = save({ annualSalary: 42_000, payPaidFrom: "2026-01" });
    });
    await waitFor(() => expect(patches(api)).toHaveLength(1));
    await signInNext();
    let result: string | undefined;
    await act(async () => {
      held.answer(() => fail("client", 400, "pay_month_too_early"));
      result = await saving;
    });
    expect(result).toBe("failed");
    expect(patches(api)).toHaveLength(1);
    expect(seen.current.getQueryData(queryKeys.userProfile())).toEqual(NEXT_PERSON);
  });

  it.each([
    ["the year of birth", { birthYear: 1990 }, true],
    ["the check-in day", { checkInDay: 4 }, false],
  ])(
    "saving %s reads the household's retirement figures again: %#",
    async (_name, update, again) => {
      const { save, queryClient } = await mounted({
        "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
        "PATCH /user-profile": () => ({ updatedAt: "2026-11-21T10:00:00.000Z" }),
      });
      queryClient.setQueryData(queryKeys.householdRetirement(), {});
      await act(async () => {
        await save(update);
      });
      expect(queryClient.getQueryState(queryKeys.householdRetirement())?.isInvalidated).toBe(again);
    },
  );

  it("a second save sends the version the first one returned", async () => {
    let n = 0;
    const { api, save } = await mounted({
      "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
      "PATCH /user-profile": () => {
        n += 1;
        return { updatedAt: `2026-11-2${n}T10:00:00.000Z` };
      },
    });
    await act(async () => {
      await Promise.all([save({ checkInDay: 4 }), save({ checkInDay: 5 })]);
    });
    const patches = api.calls.filter((c) => c.method === "PATCH") as Array<{ ifMatch?: string }>;
    expect(patches.map((c) => c.ifMatch)).toEqual([
      '"2026-11-20T09:15:00.000Z"',
      '"2026-11-21T10:00:00.000Z"',
    ]);
  });

  it("a 412 reads the profile again, saves nothing and says conflict", async () => {
    let reads = 0;
    const { api, save, queryClient } = await mounted({
      "GET /user-profile": () => {
        reads += 1;
        // Changed on the website in the meantime: the second read has the other value.
        return { netWorthCountsProperty: reads === 1, updatedAt: UPDATED_AT };
      },
      "PATCH /user-profile": () => fail("client", 412, "precondition_failed"),
    });
    let result: string | undefined;
    await act(async () => {
      result = await save({ netWorthCountsProperty: true });
    });
    expect(result).toBe("conflict");
    expect(reads).toBe(2);
    expect(queryClient.getQueryData(queryKeys.userProfile())).toEqual({
      netWorthCountsProperty: false,
      updatedAt: UPDATED_AT,
    });
    // And the screen reading the profile shows the value read again.
    await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("false"));
    expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
  });

  it("a failed save leaves the cache as it was and says failed", async () => {
    const { save, queryClient } = await mounted({
      "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
      "PATCH /user-profile": () => fail("server", 500),
    });
    let result: string | undefined;
    await act(async () => {
      result = await save({ netWorthCountsProperty: false });
    });
    expect(result).toBe("failed");
    expect(queryClient.getQueryData(queryKeys.userProfile())).toEqual({
      netWorthCountsProperty: true,
      updatedAt: UPDATED_AT,
    });
  });
});

/** The email query switched off, as restored offline. */
function OffEmail() {
  const email = useUserEmail({ enabled: false });
  return <Text>{email.status}</Text>;
}

describe("useProfile", () => {
  it("sends no request while switched off (restored offline)", async () => {
    const api = fakeApi({ "GET /user-profile": () => ({}) });
    const { ui } = withApi(<Off />, api.client);
    await render(ui);
    expect(screen.getByText("pending")).toBeOnTheScreen();
    expect(api.request).not.toHaveBeenCalled();
  });
});

describe("fetchUserEmail and useUserEmail", () => {
  it("returns the email or null, and defaults a body lacking email to null (older backend)", async () => {
    const sampleEmail = ["person", "example.com"].join("@");
    const api = fakeApi({ "GET /user-profile/email": () => ({ email: sampleEmail }) });
    await expect(fetchUserEmail(api.client)).resolves.toBe(sampleEmail);

    const nullApi = fakeApi({ "GET /user-profile/email": () => ({ email: null }) });
    await expect(fetchUserEmail(nullApi.client)).resolves.toBeNull();

    const olderApi = fakeApi({ "GET /user-profile/email": () => ({}) });
    await expect(fetchUserEmail(olderApi.client)).resolves.toBeNull();
  });

  it("sends no request while switched off (restored offline)", async () => {
    const api = fakeApi({ "GET /user-profile/email": () => ({ email: null }) });
    const { ui } = withApi(<OffEmail />, api.client);
    await render(ui);
    expect(screen.getByText("pending")).toBeOnTheScreen();
    expect(api.request).not.toHaveBeenCalled();
  });
});

function ChecklistHarness({ onReady }: { onReady(actions: ChecklistMutations): void }) {
  const profile = useProfile();
  const actions = useChecklistMutations();
  useEffect(() => {
    onReady(actions);
  }, [actions, onReady]);
  return (
    <Text testID="dismissed">
      {String(profile.data?.setupChecklistDismissed ?? false)}:
      {(profile.data?.setupChecklistCompletedSteps ?? []).join(",")}
    </Text>
  );
}

describe("parseOnboardingProfile and checklist mutations", () => {
  it("parses onboarding profile fields loosely and rejects broken types", () => {
    expect(parseOnboardingProfile({ annualSalary: 45_000, taxRegion: "SCOTLAND" })).toEqual({
      annualSalary: 45_000,
      taxRegion: "SCOTLAND",
    });
    expect(parseOnboardingProfile({ annualSalary: "lots" })).toBeNull();
  });

  it("patchChecklist sends step or dismissed without If-Match and validates body before sending", async () => {
    const api = fakeApi({
      "PATCH /user-profile/checklist": () => ({
        setupChecklistCompletedSteps: ["tax"],
        setupChecklistDismissed: false,
      }),
    });
    await patchChecklist(api.client, { step: "tax", completed: true });
    await patchChecklist(api.client, { dismissed: true });
    expect(api.calls).toEqual([
      { method: "PATCH", path: "/user-profile/checklist", body: { step: "tax", completed: true } },
      { method: "PATCH", path: "/user-profile/checklist", body: { dismissed: true } },
    ]);
    await expect(
      patchChecklist(api.client, { step: "tax", completed: true, dismissed: true }),
    ).rejects.toThrow();
  });

  it("useChecklistMutations writes returned checklist state into queryKeys.userProfile", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({
        onboardingCompleted: true,
        setupChecklistCompletedSteps: [],
        setupChecklistDismissed: false,
      }),
      "PATCH /user-profile/checklist": (body) => {
        const isDismiss = typeof body === "object" && body !== null && "dismissed" in body;
        return isDismiss
          ? { setupChecklistDismissed: true, setupChecklistCompletedSteps: ["budget"] }
          : { setupChecklistDismissed: false, setupChecklistCompletedSteps: ["budget"] };
      },
    });
    let actions: ChecklistMutations | undefined;
    const { ui, queryClient } = withApi(
      <ChecklistHarness onReady={(a) => (actions = a)} />,
      api.client,
    );
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("dismissed")).toHaveTextContent("false:"));
    await act(async () => {
      await actions?.markStep("budget", true);
    });
    await waitFor(() => expect(screen.getByTestId("dismissed")).toHaveTextContent("false:budget"));
    await act(async () => {
      await actions?.dismiss();
    });
    await waitFor(() => expect(screen.getByTestId("dismissed")).toHaveTextContent("true:budget"));
    expect(
      queryClient.getQueryData<AppProfile>(queryKeys.userProfile())?.setupChecklistDismissed,
    ).toBe(true);
  });
});

describe("useSaveProfile with changes kept on the phone (11 December 2026)", () => {
  it("online, a save made while an earlier profile change waits for the person is kept behind it, never sent over it", async () => {
    const phone = memoryOutboxDevice([
      {
        id: "waiting",
        kind: "profile.update",
        queuedAt: 0,
        target: "profile",
        body: { annualSalary: 42_000 },
        base: { annualSalary: 40_000 },
        version: UPDATED_AT,
        check: { reason: "clash", theirs: { annualSalary: 41_000 }, version: UPDATED_AT },
      },
    ]);
    const api = fakeApi({
      "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
      "PATCH /user-profile": () => ({ updatedAt: "2026-11-21T10:00:00.000Z" }),
    });
    const queryClient = testQueryClient();
    let save: SaveProfile | undefined;
    const { ui } = withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={false}
      >
        <Harness onSave={(s) => (save = s)} />
      </OutboxProvider>,
      api.client,
      queryClient,
    );
    await render(ui);
    await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("true"));
    await waitFor(() => expect(phone.saved()).toHaveLength(1));
    let result: string | undefined;
    await act(async () => {
      result = await save?.({ checkInDay: 4 });
    });
    expect(result).toBe("kept");
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(phone.saved().map((edit) => edit.body)).toEqual([
      { annualSalary: 42_000 },
      { checkInDay: 4 },
    ]);
    // The profile read says nothing of the choice, as one from before Flump had it: it was off.
    await act(async () => {
      await save?.({ taxPotPaymentsOnAccount: true });
    });
    expect(phone.saved().at(-1)?.base).toMatchObject({ taxPotPaymentsOnAccount: false });
  });
});

describe("profileFullName", () => {
  it("joins the first and last names, trimmed", () => {
    expect(profileFullName({ firstName: " Sam ", lastName: "Taylor " })).toBe("Sam Taylor");
    expect(profileFullName({ firstName: "Sam", lastName: null })).toBe("Sam");
    expect(profileFullName({ firstName: "", lastName: "Taylor" })).toBe("Taylor");
  });

  it("is null with no name saved, or no profile", () => {
    expect(profileFullName({ firstName: "  ", lastName: null })).toBeNull();
    expect(profileFullName(undefined)).toBeNull();
  });
});

/** Online, with an empty outbox; the PATCH answers with `firstAnswer` once, then saves. */
async function online(firstAnswer: () => never) {
  const phone = memoryOutboxDevice();
  let patches = 0;
  const api = fakeApi({
    "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
    "PATCH /user-profile": () => {
      patches += 1;
      if (patches === 1) {
        firstAnswer();
      }
      return { checkInDay: 4, updatedAt: "2026-11-21T10:00:00.000Z" };
    },
  });
  const queryClient = testQueryClient();
  let save: SaveProfile | undefined;
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={false}
    >
      <Harness onSave={(s) => (save = s)} />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("true"));
  let result: string | undefined;
  await act(async () => {
    result = await save?.({ checkInDay: 4 });
  });
  return { phone, api, queryClient, result };
}

describe("useSaveProfile when Flump cannot be reached with the network up (device check, 12 December 2026)", () => {
  it.each([
    ["no answer (no route to Flump, or a timeout)", () => fail("unavailable")],
    ["a 502 from the gateway", () => fail("server", 502)],
    ["a 503 from the gateway", () => fail("server", 503)],
    ["a 504 from the gateway", () => fail("server", 504)],
  ])(
    "%s: the save is kept with the version read, and goes once Flump answers a read",
    async (_name, answer) => {
      const { phone, api, queryClient, result } = await online(answer);
      expect(result).toBe("kept");
      expect(phone.saved()).toEqual([
        expect.objectContaining({
          kind: "profile.update",
          body: { checkInDay: 4 },
          version: UPDATED_AT,
        }),
      ]);
      // Flump answers again: the next read lands, and the kept change goes with its If-Match.
      await act(async () => {
        await queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
      });
      await waitFor(() => expect(phone.saved()).toEqual([]));
      const patches = api.calls.filter((call) => call.method === "PATCH");
      expect(patches).toHaveLength(2);
      expect(patches[1]?.ifMatch).toBe(`"${UPDATED_AT}"`);
    },
  );

  it("no answer until the person has signed out: nothing is kept for the next person", async () => {
    const phone = memoryOutboxDevice();
    const { held, route } = heldRequest();
    const { api, save, seen, signInNext } = await inSession(
      {
        "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
        "PATCH /user-profile": route,
      },
      phone,
    );
    let saving: Promise<string> = Promise.resolve("");
    await act(async () => {
      saving = save({ checkInDay: 4 });
    });
    await waitFor(() => expect(patches(api)).toHaveLength(1));
    await signInNext();
    let result: string | undefined;
    await act(async () => {
      held.answer(() => fail("unavailable"));
      result = await saving;
    });
    expect(result).toBe("failed");
    expect(phone.saved()).toEqual([]);
    expect(seen.current.getQueryData(queryKeys.userProfile())).toEqual(NEXT_PERSON);
  });

  it.each([
    ["a 500 from Flump itself", () => fail("server", 500)],
    ["a 400 from Flump", () => fail("client", 400)],
  ])("%s: Flump answered, so nothing is kept and the save says failed", async (_name, answer) => {
    const { phone, result } = await online(answer);
    expect(result).toBe("failed");
    expect(phone.saved()).toEqual([]);
  });
});

const kept = (phone: ReturnType<typeof memoryOutboxDevice>) =>
  JSON.stringify(phone.saved()).includes("data:image");

async function pictureSave(
  phone: ReturnType<typeof memoryOutboxDevice>,
  patch: FakeRoute,
  { offline = false }: { offline?: boolean } = {},
) {
  const api = fakeApi({
    "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
    "PATCH /user-profile": patch,
  });
  const queryClient = testQueryClient();
  queryClient.setQueryData(queryKeys.userProfile(), {
    netWorthCountsProperty: true,
    updatedAt: UPDATED_AT,
  });
  let save: SaveProfile | undefined;
  const { ui } = withApi(
    <OutboxProvider
      device={phone.device}
      api={api.client}
      queryClient={queryClient}
      offline={offline}
    >
      <Harness onSave={(s) => (save = s)} />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("true"));
  let result: string | undefined;
  await act(async () => {
    result = await save?.({ avatarUrl: "data:image/jpeg;base64,YQ==" }, { online: true });
  });
  return { api, result };
}

describe("useSaveProfile online only (a picture)", () => {
  it("Flump out of reach: fails, and nothing is kept on the phone", async () => {
    const phone = memoryOutboxDevice();
    const { result } = await pictureSave(phone, () => fail("unavailable"));
    expect(result).toBe("failed");
    expect(kept(phone)).toBe(false);
  });

  it("offline: fails without a request, and nothing is kept on the phone", async () => {
    const phone = memoryOutboxDevice();
    const { api, result } = await pictureSave(phone, () => ({}), { offline: true });
    expect(result).toBe("failed");
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(kept(phone)).toBe(false);
  });

  it("behind a change that waits for the person: not sent over it, nor kept", async () => {
    const phone = memoryOutboxDevice([
      {
        id: "waiting",
        kind: "profile.update",
        queuedAt: 0,
        target: "profile",
        body: { annualSalary: 42_000 },
        base: { annualSalary: 40_000 },
        version: UPDATED_AT,
        check: { reason: "clash", theirs: { annualSalary: 41_000 }, version: UPDATED_AT },
      },
    ]);
    const { api, result } = await pictureSave(phone, () => ({}));
    expect(result).toBe("failed");
    expect(api.calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(kept(phone)).toBe(false);
  });

  it("is not sent once the person signs out while a waiting change goes first", async () => {
    const phone = memoryOutboxDevice([keptProfileEdit({ checkInDay: 4 })]);
    const { held, route } = heldRequest();
    const { api, save, signInNext } = await inSession(
      {
        "GET /user-profile": () => ({ netWorthCountsProperty: true, updatedAt: UPDATED_AT }),
        "PATCH /user-profile": route,
      },
      phone,
    );
    let saving: Promise<string> = Promise.resolve("");
    await act(async () => {
      saving = save({ avatarUrl: "data:image/jpeg;base64,YQ==" }, { online: true });
    });
    // The waiting change is being sent; the person signs out before Flump answers it.
    await waitFor(() => expect(patches(api)).toHaveLength(1));
    await signInNext();
    let result: string | undefined;
    await act(async () => {
      held.answer(() => ({ checkInDay: 4, updatedAt: "2026-11-21T10:00:00.000Z" }));
      result = await saving;
    });
    expect(result).toBe("failed");
    expect(patches(api).map((call) => call.body)).toEqual([{ checkInDay: 4 }]);
  });
});
