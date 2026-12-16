import { act, renderHook, screen } from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";
import { Toast } from "../../components/Toast/Toast";
import { OFFLINE_EDITS } from "../../copy/offline";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { useKeptAccountNotice } from "../offline/useKeptAccountNotice";
import { useAccountForm } from "./useAccountForm";
import type { FormAccount } from "./useAccountForm";

function wrapper(api = fakeApi({})) {
  return ({ children }: { children: ReactNode }) =>
    withApi(children as ReactElement, api.client).ui;
}

describe("useAccountForm balanceTextRef", () => {
  it("keeps balanceTextRef in step when balance is cleared via set() before a type change", async () => {
    const { result } = await renderHook(
      () =>
        useAccountForm({
          mode: { kind: "add" },
          accounts: [],
          partnerMode: false,
          onSaved: jest.fn(),
          onDeleted: jest.fn(),
        }),
      { wrapper: wrapper() },
    );

    await act(async () => result.current.setFigure("balance", 50, "50"));
    expect(result.current.form.balance).toBe("50");

    await act(async () => result.current.set("balance", ""));
    expect(result.current.form.balance).toBe("");

    await act(async () => result.current.setType("Saving"));
    expect(result.current.form.balance).toBe("");
  });

  it("initialises balanceTextRef from the loaded account on the edit-load path", async () => {
    const account: FormAccount = {
      id: "acc-1",
      name: "Overdrawn current",
      type: "Current",
      balance: -50,
    };
    const { result } = await renderHook(
      () =>
        useAccountForm({
          mode: { kind: "edit", account },
          accounts: [account],
          partnerMode: false,
          onSaved: jest.fn(),
          onDeleted: jest.fn(),
        }),
      { wrapper: wrapper() },
    );

    expect(result.current.form.balance).toBe("-50");

    // An overdrawn -50 shows as 50 owed on a card, and -50 again back on Current.
    await act(async () => result.current.setType("Credit Card"));
    expect(result.current.form.balance).toBe("50");

    await act(async () => result.current.setType("Current"));
    expect(result.current.form.balance).toBe("-50");

    await act(async () => result.current.set("balance", ""));
    await act(async () => result.current.setType("Saving"));
    expect(result.current.form.balance).toBe("");
  });
});

const card: FormAccount = {
  id: "od-1",
  name: "Card",
  type: "Credit Card",
  balance: -500,
};

/** The form opened to edit this account, over a fake API whose calls the test reads. */
const editHook = async (account: FormAccount) => {
  const api = fakeApi({});
  const rendered = await renderHook(
    () =>
      useAccountForm({
        mode: { kind: "edit", account },
        accounts: [account],
        partnerMode: false,
        onSaved: jest.fn(),
        onDeleted: jest.fn(),
      }),
    { wrapper: wrapper(api) },
  );
  return { ...rendered, api };
};

describe("useAccountForm type change and the shown balance", () => {
  it("shows a card of 500 owed as -500 on Current; an edit there sends it negative", async () => {
    // The answer is not read here: the request body is what this checks.
    const { result, api } = await editHook(card);
    expect(result.current.form.balance).toBe("500");
    await act(async () => result.current.setType("Current"));
    expect(result.current.form.balance).toBe("-500");
    // Unchanged, the stored -500 is kept: no balance is sent.
    await act(async () => result.current.save());
    expect(api.calls.at(-1)).toMatchObject({ method: "PATCH", body: { type: "Current" } });
    expect(api.calls.at(-1)?.body).not.toHaveProperty("balance");
    await act(async () => result.current.setFigure("balance", -600, "-600"));
    await act(async () => result.current.save());
    expect(api.calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: "/accounts/od-1",
      body: { type: "Current", balance: -600 },
    });
  });

  it("clears a card's rate on Card to Current, where it would read as the overdraft's", async () => {
    const { result } = await editHook({ ...card, interestRate: 24.9, creditLimit: 1000 });
    await act(async () => result.current.setType("Current"));
    expect(result.current.form).toMatchObject({ interestRate: "", creditLimit: "1000" });
  });

  it("leaves the shown amount of a card moved to Saving (CH-4 turns it positive)", async () => {
    const { result } = await editHook(card);
    await act(async () => result.current.setType("Saving"));
    expect(result.current.form.balance).toBe("500");
  });
});

const MORTGAGE_ID = "44444444-4444-4444-8444-444444444444";
const PROPERTY_ID = "55555555-5555-4555-8555-555555555555";
const mortgage: FormAccount = {
  id: MORTGAGE_ID,
  name: "Residential mortgage",
  type: "Mortgage",
  balance: -186_000,
  updatedAt: "2026-12-16T09:00:00.000Z",
};

/** The page the add form goes back to (Accounts), saying a kept change once. */
function BackPage() {
  const kept = useKeptAccountNotice();
  return kept ? <Toast key={kept.count} message={kept.message} testID="back-kept" /> : null;
}

/** The form on a phone that keeps changes (online), beside the page it goes back to. */
function keepingWrapper(
  api: ReturnType<typeof fakeApi>,
  phone: ReturnType<typeof memoryOutboxDevice>,
  queryClient: ReturnType<typeof testQueryClient>,
) {
  return ({ children }: { children: ReactNode }) =>
    withApi(
      <OutboxProvider
        device={phone.device}
        api={api.client}
        queryClient={queryClient}
        offline={false}
      >
        {children}
        <BackPage />
      </OutboxProvider>,
      api.client,
      queryClient,
    ).ui;
}

describe("useAccountForm: Add an estimate's mortgage link kept on this phone", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("closes as linked, keeps the link to send later, and the page it goes back to says so", async () => {
    // The network is up: the property is added, then Flump cannot be reached for the link.
    const api = fakeApi({
      "POST /accounts": (body) => Object.assign({}, body, { id: PROPERTY_ID }),
      [`PATCH /accounts/${MORTGAGE_ID}`]: () => fail("unavailable"),
    });
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    const onSaved = jest.fn();
    const { result } = await renderHook(
      () =>
        useAccountForm({
          mode: { kind: "add", estimate: true },
          accounts: [mortgage],
          partnerMode: false,
          onSaved,
          onDeleted: jest.fn(),
        }),
      { wrapper: keepingWrapper(api, phone, queryClient) },
    );
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(result.current.form.type).toBe("Property");
    await act(async () => result.current.setFigure("balance", 310_000, "310000"));
    await act(async () => result.current.save());
    await act(async () => jest.advanceTimersByTimeAsync(0));
    // Linked once sent: no "not linked" notice.
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith(undefined);
    expect(phone.saved()).toMatchObject([
      { kind: "account.update", target: MORTGAGE_ID, body: { linkedAccountId: PROPERTY_ID } },
    ]);
    expect(screen.getByTestId("back-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
  });
});
