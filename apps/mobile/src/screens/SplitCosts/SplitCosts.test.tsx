import { CreateSplitGroupRequest } from "@flump/api-contract";
import type { SplitGroupSummaryDto } from "@flump/api-contract";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { GROUP, keptCostEdit, LISBON, LISBON_SUMMARY } from "../../data/splitCostsTestData";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { SplitCosts } from "./SplitCosts";

const summary = (n: number, over: Partial<SplitGroupSummaryDto>): SplitGroupSummaryDto => ({
  ...LISBON_SUMMARY,
  id: `00000000-0000-4000-8000-00000000020${n}`,
  ...over,
});
const FLAT_SHARE = summary(1, { name: "The new flat", yourBalance: -12.5, currency: "EUR" });
const SKIING = summary(2, { name: "Skiing", yourBalance: 0, allSettled: true });
const EVEN = summary(3, { name: "Walking club", yourBalance: 0, costCount: 1, peopleCount: 1 });
const NEW = summary(4, { name: "Rome", yourBalance: 0, costCount: 0 });

async function show(
  routes: Parameters<typeof fakeApi>[0],
  offline = false,
  over: { onOpenShared?: () => void } = {},
) {
  const api = fakeApi({ "GET /user-profile": () => ({ firstName: "Sam" }), ...routes });
  const props = {
    offline,
    onRetry: jest.fn(),
    onSignOut: jest.fn(),
    onOpenGroup: jest.fn(),
    ...over,
  };
  await render(withApi(<SplitCosts {...props} />, api.client).ui);
  return { api, props, user: userEvent.setup() };
}

const noop = () => undefined;

describe("SplitCosts", () => {
  it("lists each group with where the reader stands, settled ones folded away", async () => {
    const { props, user } = await show({
      "GET /split-groups": () => ({ groups: [LISBON_SUMMARY, FLAT_SHARE, EVEN, NEW, SKIING] }),
    });
    const lisbon = await screen.findByRole("button", {
      name: "Lisbon, 3 people, 2 costs, £35.00, You are owed",
    });
    expect(
      screen.getByRole("button", { name: "The new flat, 3 people, 2 costs, €12.50, You owe" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Walking club, 1 person, 1 cost, Settled" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Rome, 3 people, 0 costs, No costs yet" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Skiing")).toBeNull();
    await user.press(screen.getByText("Settled groups"));
    expect(screen.getByText("Skiing")).toBeOnTheScreen();
    await user.press(lisbon);
    expect(props.onOpenGroup).toHaveBeenCalledWith(LISBON_SUMMARY.id);
  });

  it("leads to a group they were sent, only while the phone holds its link", async () => {
    const onOpenShared = jest.fn();
    const { user } = await show({ "GET /split-groups": () => ({ groups: [] }) }, false, {
      onOpenShared,
    });
    await user.press(await screen.findByRole("button", { name: "Open the group you were sent" }));
    expect(onOpenShared).toHaveBeenCalledTimes(1);
    await show({ "GET /split-groups": () => ({ groups: [] }) });
    expect(screen.queryByTestId("split-open-shared")).toBeNull();
  });

  it("reads a newer backend's extra fields as if they were not there", async () => {
    await show({
      "GET /split-groups": () => ({ groups: [{ ...LISBON_SUMMARY, colour: "teal" }], more: 1 }),
    });
    expect(await screen.findByText("Lisbon")).toBeOnTheScreen();
  });

  it("makes the first group and opens it", async () => {
    const { api, props, user } = await show({
      "GET /split-groups": () => ({ groups: [] }),
      "POST /split-groups": () => LISBON,
    });
    await screen.findByText("Start your first group");
    await user.press(screen.getByTestId("split-new-group"));
    expect(screen.getByTestId("split-new-group-form-you").props.value).toBe("Sam");
    await user.type(screen.getByTestId("split-new-group-form-name"), "Lisbon");
    await user.press(screen.getByTestId("split-new-group-form-submit"));
    await waitFor(() => expect(props.onOpenGroup).toHaveBeenCalledTimes(1));
    const post = api.calls.find((c) => c.method === "POST");
    expect(post?.body).toMatchObject({ name: "Lisbon", me: { name: "Sam" }, people: [] });
    expect(props.onOpenGroup).toHaveBeenCalledWith(CreateSplitGroupRequest.parse(post?.body).id);
    expect(screen.queryByTestId("split-new-group-sheet")).toBeNull();
  });

  it("keeps the form and its ids when the answer is lost, so trying again is the same group", async () => {
    let lost = true;
    const { api, props, user } = await show({
      "GET /split-groups": () => ({ groups: [] }),
      "POST /split-groups": () => (lost ? fail("unavailable", 503) : LISBON),
    });
    await screen.findByText("Start your first group");
    await user.press(screen.getByTestId("split-new-group"));
    await user.type(screen.getByTestId("split-new-group-form-name"), "Lisbon");
    await user.press(screen.getByTestId("split-new-group-form-submit"));
    expect(
      await screen.findByText("We could not save that. Check your connection and try again."),
    ).toBeOnTheScreen();
    expect(props.onOpenGroup).not.toHaveBeenCalled();
    lost = false;
    await user.press(screen.getByTestId("split-new-group-form-submit"));
    await waitFor(() => expect(props.onOpenGroup).toHaveBeenCalledTimes(1));
    const [first, second] = api.calls.filter((c) => c.method === "POST");
    expect(second?.body).toEqual(first?.body);
  });

  it("two presses before the answer make one group", async () => {
    const { api, props, user } = await show({
      "GET /split-groups": () => ({ groups: [] }),
      "POST /split-groups": () => LISBON,
    });
    await screen.findByText("Start your first group");
    await user.press(screen.getByTestId("split-new-group"));
    await user.type(screen.getByTestId("split-new-group-form-name"), "Lisbon");
    const press: () => void = screen.getByTestId("split-new-group-form-submit").props.onClick;
    await act(async () => {
      press();
      press();
    });
    await waitFor(() => expect(props.onOpenGroup).toHaveBeenCalledTimes(1));
    expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("says a refused group may already be there", async () => {
    const { user } = await show({
      "GET /split-groups": () => ({ groups: [] }),
      "POST /split-groups": () => fail("client", 409),
    });
    await screen.findByText("Start your first group");
    await user.press(screen.getByTestId("split-new-group"));
    await user.type(screen.getByTestId("split-new-group-form-name"), "Lisbon");
    await user.press(screen.getByTestId("split-new-group-form-submit"));
    expect(await screen.findByText(/^We could not make this group\./)).toBeOnTheScreen();
    await user.press(screen.getByTestId("split-new-group-form-cancel"));
    await user.press(screen.getByTestId("split-new-group"));
    expect(screen.queryByText(/^We could not make this group\./)).toBeNull();
  });

  it("a failed read is a failure with Try again, never an empty list", async () => {
    let fails = true;
    const { user } = await show({
      "GET /split-groups": () => (fails ? fail("client", 400) : { groups: [LISBON_SUMMARY] }),
    });
    expect(await screen.findByText("We could not load your groups")).toBeOnTheScreen();
    expect(screen.queryByText("Start your first group")).toBeNull();
    fails = false;
    await user.press(screen.getByTestId("split-costs-retry"));
    expect(await screen.findByText("Lisbon")).toBeOnTheScreen();
  });

  it("offline it shows the Offline state and reads no groups", async () => {
    const { api } = await show({ "GET /split-groups": () => ({ groups: [LISBON_SUMMARY] }) }, true);
    expect(screen.getByText("We could not reach Flump")).toBeOnTheScreen();
    expect(api.calls.filter((c) => c.path === "/split-groups")).toEqual([]);
  });

  it("offline on a phone that keeps costs, it lists the groups with what waits counted in", async () => {
    const queryClient = testQueryClient();
    queryClient.setQueryData(queryKeys.splitGroups(), [LISBON_SUMMARY, FLAT_SHARE]);
    queryClient.setQueryData(queryKeys.splitGroup(GROUP), { group: LISBON, activity: [] });
    const api = fakeApi({});
    const onOpenGroup = jest.fn();
    const { ui } = withApi(
      <OutboxProvider
        device={memoryOutboxDevice([keptCostEdit()]).device}
        api={null}
        queryClient={queryClient}
        offline
      >
        <SplitCosts offline onRetry={noop} onSignOut={noop} onOpenGroup={onOpenGroup} />
      </OutboxProvider>,
      api.client,
      queryClient,
    );
    await render(ui);
    // Worked by hand: 35.00, and 8.00 of the 12.00 tram that Sam paid.
    const lisbon = await screen.findByRole("button", {
      name: "Lisbon, 3 people, 3 costs · Not sent yet, £43.00, You are owed",
    });
    expect(
      screen.getByRole("button", { name: "The new flat, 3 people, 2 costs, €12.50, You owe" }),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("split-new-group")).toBeNull();
    await userEvent.setup().press(lisbon);
    expect(onOpenGroup).toHaveBeenCalledWith(GROUP);
    expect(api.calls.filter((c) => c.path.startsWith("/split-groups"))).toEqual([]);
  });

  it("a group no longer in the list is forgotten, with its people's names", async () => {
    const queryClient = testQueryClient();
    const gone = "00000000-0000-4000-8000-000000000999";
    queryClient.setQueryData(queryKeys.splitGroup(GROUP), { group: LISBON, activity: [] });
    queryClient.setQueryData(queryKeys.splitGroup(gone), { group: LISBON, activity: [] });
    const api = fakeApi({ "GET /split-groups": () => ({ groups: [LISBON_SUMMARY] }) });
    const page = <SplitCosts offline={false} onRetry={noop} onSignOut={noop} onOpenGroup={noop} />;
    await render(withApi(page, api.client, queryClient).ui);
    await screen.findByText("Lisbon");
    expect(queryClient.getQueryData(queryKeys.splitGroup(gone))).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.splitGroup(GROUP))).toBeDefined();
  });

  it("a group made since the list was read is kept, though the list does not name it", async () => {
    const queryClient = testQueryClient();
    const made = queryKeys.splitGroup("00000000-0000-4000-8000-000000000998");
    queryClient.setQueryData(
      made,
      { group: LISBON, activity: [] },
      { updatedAt: Date.now() + 60_000 },
    );
    const api = fakeApi({ "GET /split-groups": () => ({ groups: [LISBON_SUMMARY] }) });
    const page = <SplitCosts offline={false} onRetry={noop} onSignOut={noop} onOpenGroup={noop} />;
    await render(withApi(page, api.client, queryClient).ui);
    await screen.findByText("Lisbon");
    expect(queryClient.getQueryData(made)).toBeDefined();
  });

  it("holds at 200% text", async () => {
    const api = fakeApi({
      "GET /user-profile": () => ({}),
      "GET /split-groups": () => ({ groups: [LISBON_SUMMARY, FLAT_SHARE] }),
    });

    await expectHoldsAtDoubleText(
      <ApiProvider client={api.client} queryClient={testQueryClient()}>
        <SplitCosts offline={false} onRetry={noop} onSignOut={noop} onOpenGroup={noop} />
      </ApiProvider>,
      { ready: async () => void (await screen.findByText("Lisbon")) },
    );
  });
});
