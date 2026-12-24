import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { ACCOUNT_FORM_TYPES, accountFieldSet } from "@flump/finance-engine/account-form";
import { setDisplayCurrency } from "@flump/format";
import { spacing } from "@flump/tokens/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { notificationAsync } from "expo-haptics";
import { AccessibilityInfo, Alert } from "react-native";
import { Text } from "../../components/Text/Text";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { ApiProvider } from "../../data/ApiProvider";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { household, NOW, routes, SEEDS } from "../../features/check-in/checkInTestData";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountFormScreen } from "./AccountForm";
import type { AccountFormScreenProps } from "./AccountForm";

type Open = AccountFormScreenProps["open"];

/** A backend whose profile has these pages switched on. */
function withPages(enabledPages: Array<string>) {
  return fakeApi(
    routes(household(), {
      "GET /user-profile": () => ({ ...household().profile, enabledPages }),
    }),
  );
}

async function form(api: ReturnType<typeof fakeApi>, open: Open, offline = false) {
  const props = {
    onSaved: jest.fn(),
    onDeleted: jest.fn(),
    onCancel: jest.fn(),
    onBackToAccounts: jest.fn(),
  };
  const { ui } = withApi(
    <AccountFormScreen
      {...props}
      open={open}
      offline={offline}
      header={(title) => <Text testID="header-title">{title}</Text>}
    />,
    api.client,
  );
  await render(ui);
  await screen.findByTestId("account-form");
  return props;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
/** Opens a select's sheet and chooses one of its options. */
async function choose(select: string, value: string) {
  await press(select);
  await press(`${select}-option-${value}`);
}
const save = async () => {
  await press("account-form-save");
  await settle();
};

const ID = "0f6b1c1e-3c55-4f43-9a52-1f4c9f6f2a11";
const created = (body: unknown) => ({ id: ID, ...(body as object) });
/** A home saved through the pair route, answered with the property only. */
const pairSaved = () => ({ property: { id: ID }, mortgage: null });
const posts = (api: ReturnType<typeof fakeApi>) => api.calls.filter((c) => c.method !== "GET");

// The first render in a file pays the cold module load (as the S6 screens): taken here.
beforeAll(async () => {
  await form(fakeApi(routes(household())), { kind: "add" });
  screen.unmount();
}, 30_000);

/** The add route as the backend runs it, its first answer lost: one account a key. */
const addsUnheard = () => {
  const landed = new Map<string | undefined, string>();
  let heard = false;
  const api: ReturnType<typeof fakeApi> = fakeApi(
    routes(household(), {
      "POST /accounts": (body: unknown) => {
        const key = api.calls.at(-1)?.idempotencyKey;
        const sent = JSON.stringify(body);
        if ((landed.get(key) ?? sent) !== sent) {
          return fail("client", 422, "idempotency_key_reused");
        }
        landed.set(key, sent);
        if (!heard) {
          heard = true;
          return fail("unavailable");
        }
        return created(body);
      },
      [`PATCH /accounts/${ID}`]: created,
    }),
  );
  return api;
};
const addSaver = async (name: string) => {
  await choose("account-form-type", "Saving");
  await type("account-form-name", name);
  await type("account-form-balance", "500");
  await save();
};

/** The pair route as the backend runs it: one save a key, replayed for the same body only. */
const landsUnheard = () => {
  const landed = new Map<string | undefined, string>();
  let heard = false;
  const api: ReturnType<typeof fakeApi> = fakeApi(
    routes(household(), {
      "POST /accounts/home-pair": (body: unknown) => {
        const key = api.calls.at(-1)?.idempotencyKey;
        const sent = JSON.stringify(body);
        if ((landed.get(key) ?? sent) !== sent) {
          return fail("client", 422, "idempotency_key_reused");
        }
        landed.set(key, sent);
        if (!heard) {
          heard = true;
          return fail("unavailable");
        }
        return pairSaved();
      },
    }),
  );
  return api;
};
const addHome = async (api: ReturnType<typeof fakeApi>, name: string) => {
  const props = await form(api, { kind: "add", type: "Property" });
  await type("home-form-name", name);
  await type("home-form-value", "250000");
  await save();
  return props;
};

const shown = (id: string) => screen.queryByTestId(id) !== null;

describe("AccountForm: add", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("an add whose answer was lost, changed and saved again, changes the account it made", async () => {
    const api = addsUnheard();
    const { onSaved } = await form(api, { kind: "add" });
    await addSaver("Pot");
    expect(onSaved).not.toHaveBeenCalled();
    await type("account-form-name", "Jar");
    await save();
    expect(posts(api).at(-1)).toMatchObject({
      method: "PATCH",
      path: `/accounts/${ID}`,
      body: { name: "Jar" },
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("an account changed to a home after a lost answer: says so and saves nothing more", async () => {
    const api = addsUnheard();
    const { onSaved } = await form(api, { kind: "add" });
    await addSaver("Pot");
    await choose("account-form-type", "Property");
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.saveUnheard);
    // Heard once the list of types has closed.
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockClear();
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(announce).toHaveBeenCalledWith(ACCOUNT_FORM.saveUnheard);
    await save();
    expect(posts(api)).toHaveLength(1);
    // Changed back, it still cannot say which one landed.
    await choose("home-form-type", "Saving");
    await save();
    expect(posts(api)).toHaveLength(1);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("a home changed to an account after a lost answer: says so and saves nothing more", async () => {
    const api = landsUnheard();
    await addHome(api, "Flat");
    await choose("home-form-type", "Saving");
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.saveUnheard);
    await save();
    expect(posts(api)).toHaveLength(1);
  });

  it("an account refused outright, then changed to a home: nothing was saved, so the home is", async () => {
    const h = household();
    const api = fakeApi(
      routes(h, {
        "POST /accounts": () => fail("client", 400),
        "POST /accounts/home-pair": () => pairSaved(),
      }),
    );
    const { onSaved } = await form(api, { kind: "add" });
    await addSaver("Pot");
    await choose("account-form-type", "Property");
    expect(screen.queryByTestId("account-form-alert")).toBeNull();
    await save();
    expect(posts(api)).toHaveLength(2);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("a home refused outright, then changed to an account: the account is saved", async () => {
    const api = fakeApi(
      routes(household(), {
        "POST /accounts": created,
        "POST /accounts/home-pair": () => fail("not-found", 404, "feature_disabled"),
      }),
    );
    await addHome(api, "Flat");
    await choose("home-form-type", "Saving");
    expect(screen.queryByTestId("account-form-alert")).toBeNull();
    await type("account-form-balance", "500");
    await save();
    expect(posts(api)).toHaveLength(2);
  });

  it("a lost answer, then a refusal: the first may still have landed, so a home is not saved", async () => {
    let sent = 0;
    const api = fakeApi(
      routes(household(), {
        "POST /accounts": () => {
          sent += 1;
          return sent === 1 ? fail("unavailable") : fail("client", 400);
        },
      }),
    );
    await form(api, { kind: "add" });
    await addSaver("Pot");
    await save();
    await choose("account-form-type", "Property");
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.saveUnheard);
  });

  it("an add answered after another account was opened to edit: the next add is another", async () => {
    const h = household();
    const answer = Promise.withResolvers<unknown>();
    const api: ReturnType<typeof fakeApi> = fakeApi(
      routes(h, {
        "POST /accounts": (body: unknown) =>
          api.calls.filter((call) => call.path === "/accounts" && call.method === "POST").length > 1
            ? created(body)
            : answer.promise.then(() => created(body)),
      }),
    );
    await form(api, { kind: "add" });
    await addSaver("Pot");
    await screen.unmount();
    await form(api, { kind: "edit", id: h.idOf("Credit card") });
    await act(async () => {
      answer.resolve(null);
    });
    await screen.unmount();
    await form(api, { kind: "add" });
    await addSaver("Jar");
    const [first, second] = posts(api);
    expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
  });

  it("closed after a lost answer and opened again: says it landed, and never adds it twice", async () => {
    const api = addsUnheard();
    await form(api, { kind: "add" });
    await addSaver("Pot");
    await screen.unmount();
    const { onSaved } = await form(api, { kind: "add" });
    await addSaver("Jar");
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.savedEarlier);
    const sent = posts(api);
    expect(sent[1]?.idempotencyKey).toBe(sent[0]?.idempotencyKey);
    // Nothing more goes from here, and the next opening's add is another account.
    await save();
    expect(posts(api)).toHaveLength(2);
    expect(onSaved).not.toHaveBeenCalled();
    await screen.unmount();
    await form(api, { kind: "add" });
    await addSaver("Jar");
    expect(posts(api)[2]?.idempotencyKey).not.toBe(sent[0]?.idempotencyKey);
  });

  it("shows web's title and starts as a current account with web's fields", async () => {
    await form(fakeApi(routes(household())), { kind: "add" });
    expect(screen.getByTestId("header-title")).toHaveTextContent("Add account");
    expect(screen.getByTestId("account-form-type").props.accessibilityLabel).toBe(
      "Account type, Current account",
    );
    expect(screen.getByLabelText("Balance")).toBeOnTheScreen();
    expect(screen.queryByTestId("account-form-rate")).toBeNull();
    expect(screen.queryByTestId("account-form-delete")).toBeNull();
  });

  // Property opens the combined home form, tested on its own below.
  it.each(ACCOUNT_FORM_TYPES.filter((t) => t !== "Property"))(
    "%s shows exactly the shared field set's fields",
    async (t) => {
      await form(fakeApi(routes(household())), { kind: "add" });
      await choose("account-form-type", t);
      const set = accountFieldSet({ type: t, name: "", accountSubtype: "" });
      expect(shown("account-form-kind")).toBe(set.kind !== null);
      expect(shown("account-form-rate")).toBe(set.interestRate !== null);
      expect(shown("account-form-monthly")).toBe(set.monthlyContribution !== null);
      expect(shown("account-form-child-money")).toBe(set.childMoney !== null);
      expect(shown("account-form-plan")).toBe(set.studentLoanPlan);
      expect(shown("account-form-credit-limit")).toBe(set.creditFields);
      expect(shown("account-form-promo")).toBe(set.creditFields);
      expect(shown("account-form-overdraft-limit")).toBe(set.overdraft !== null);
      expect(shown("account-form-overdraft-rate")).toBe(set.overdraft !== null);
      expect(shown("account-form-repaid")).toBe(set.mortgageFields);
      expect(shown("account-form-years")).toBe(set.mortgageFields);
      if (set.monthlyContribution?.hint) {
        expect(screen.getByText(set.monthlyContribution.hint)).toBeOnTheScreen();
      }
      if (set.interestRate) {
        expect(screen.getByLabelText(set.interestRate.label)).toBeOnTheScreen();
      }
      // A debt asks for the amount owed.
      const owed = ["Loan", "Credit Card", "Student Loan"].includes(t);
      expect(screen.queryByLabelText(owed ? "Amount owed" : "Balance")).toBeOnTheScreen();
    },
  );

  it("asks if the money was already theirs, on, and sends it only when it is new", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "Bonus");
    await choose("account-form-type", "Saving");
    await type("account-form-balance", "7000");
    expect(screen.getByText("I already had this money before this month")).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-held-before")).toBeChecked();
    await press("account-form-held-before");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ balance: 7000, heldBefore: false });
  });

  it("asks a debt in its own words, and sends nothing when it was already owed", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "Card");
    await choose("account-form-type", "Credit Card");
    await type("account-form-balance", "500");
    expect(screen.getByText("I already owed this before this month")).toBeOnTheScreen();
    await save();
    expect(posts(api)[0]?.body).not.toHaveProperty("heldBefore");
  });

  it("marks a new savings account as a child's money", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "For Sam");
    await choose("account-form-type", "Saving");
    await type("account-form-balance", "100");
    await press("account-form-child-money");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ type: "Saving", childMoney: true });
  });

  it("holds the switch on for a Junior ISA, which is sent as a child's money", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "For Sam");
    await choose("account-form-type", "Investment");
    await choose("account-form-kind", "junior_isa");
    await type("account-form-balance", "100");
    expect(screen.getByTestId("account-form-child-money")).toBeChecked();
    expect(screen.getByTestId("account-form-child-money")).toBeDisabled();
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ accountSubtype: "junior_isa", childMoney: true });
  });

  it("adds a savings account with the fields its type shows and one key for the opening", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    const props = await form(api, { kind: "add" });
    await type("account-form-name", "Holiday fund");
    await choose("account-form-type", "Saving");
    await choose("account-form-kind", "easy_access");
    await type("account-form-balance", "1,250.50");
    await type("account-form-rate", "4.1");
    await save();
    const [call] = posts(api);
    expect(call).toMatchObject({
      method: "POST",
      path: "/accounts",
      body: {
        name: "Holiday fund",
        type: "Saving",
        accountSubtype: "easy_access",
        balance: 1250.5,
        interestRate: 4.1,
        ownership: "sole",
      },
    });
    expect(call?.idempotencyKey).toMatch(/:account$/);
    expect(props.onSaved).toHaveBeenCalledWith();
  });

  it("a debt's amount owed of £500 is sent as -500 (web's sign rule)", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "Card");
    await choose("account-form-type", "Credit Card");
    await type("account-form-balance", "500");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ type: "Credit Card", balance: -500 });
  });

  it("an overdrawn current account can be added below zero", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "Everyday");
    await type("account-form-balance", "-120");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ type: "Current", balance: -120 });
  });

  it("a current account takes an arranged overdraft limit and rate in its own section", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    expect(screen.getByTestId("account-form-section-overdraft")).toHaveTextContent("Overdraft");
    expect(
      screen.getByText("This can be below zero if the account is overdrawn."),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("account-form-promo")).toBeNull();
    await type("account-form-name", "Everyday");
    await type("account-form-balance", "-120.50");
    await type("account-form-overdraft-limit", "500");
    await type("account-form-overdraft-rate", "39.9");
    await save();
    // Typed -120.50 is sent as -120.5, the limit as 500 and the rate as 39.9.
    expect(posts(api)[0]?.body).toMatchObject({
      type: "Current",
      balance: -120.5,
      creditLimit: 500,
      interestRate: 39.9,
    });
  });

  it("refuses an overdraft rate over 100%", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "Everyday");
    await type("account-form-balance", "10");
    await type("account-form-overdraft-rate", "120");
    await save();
    expect(posts(api)).toEqual([]);
  });

  it("does not offer Overdraft when adding", async () => {
    await form(fakeApi(routes(household())), { kind: "add" });
    await press("account-form-type");
    expect(shown("account-form-type-option-Credit Card")).toBe(true);
    expect(shown("account-form-type-option-Overdraft")).toBe(false);
  });

  it("a retry after a failure reuses the same key, so it never adds twice", async () => {
    let first = true;
    const api = fakeApi(
      routes(household(), {
        "POST /accounts": (body) => {
          if (first) {
            first = false;
            fail("unavailable");
          }
          return created(body);
        },
      }),
    );
    const props = await form(api, { kind: "add" });
    await type("account-form-name", "Holiday fund");
    await type("account-form-balance", "10");
    await save();
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(
      "We could not reach Flump. Check your connection and try again.",
    );
    expect(props.onSaved).not.toHaveBeenCalled();
    await save();
    const [a, b] = posts(api);
    expect(a?.idempotencyKey).toBeDefined();
    expect(b?.idempotencyKey).toBe(a?.idempotencyKey);
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("says what to change and sends nothing: no name, no balance, a student loan with no plan", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    const api = fakeApi(routes(household()));
    await form(api, { kind: "add" });
    await choose("account-form-type", "Student Loan");
    await save();
    expect(screen.getByText("Enter a name for this account.")).toBeOnTheScreen();
    // Each error is in its control's accessible name, the one channel Android exposes for a text
    // field (device re-check: the hint was empty in TalkBack's tree).
    expect(screen.getByTestId("account-form-name").props.accessibilityLabel).toBe(
      "Name. Enter a name for this account.",
    );
    expect(screen.getByTestId("account-form-plan").props.accessibilityLabel).toBe(
      "Repayment plan, Choose a plan. Choose a repayment plan.",
    );
    expect(screen.getByText("Enter the amount owed. Use 0 if nothing is owed.")).toBeOnTheScreen();
    expect(screen.getByText("Choose a repayment plan")).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(
      "Some details need changing. Each one says what to change.",
    );
    expect(posts(api)).toEqual([]);
    // Read out on both platforms, since the alert is at the top and Save at the bottom.
    expect(announce).toHaveBeenCalledWith(
      "Some details need changing. Each one says what to change.",
    );
  });

  it("a rate above 100 and an amount it cannot read say so under the field", async () => {
    const api = fakeApi(routes(household()));
    await form(api, { kind: "add" });
    await type("account-form-name", "Savings");
    await choose("account-form-type", "Saving");
    await type("account-form-balance", "1,5,0.123");
    await type("account-form-rate", "100.5");
    await save();
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    expect(screen.getByText("Enter a percentage from 0 to 100.")).toBeOnTheScreen();
    expect(posts(api)).toEqual([]);
    // 100 itself is allowed (web's PercentInput max is 100).
    await type("account-form-rate", "100");
    await type("account-form-balance", "150");
    await save();
    expect(posts(api)).toHaveLength(1);
  });

  it("a balance at the backend's limit says so under the field; one below it saves (S8 device check)", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await type("account-form-name", "Savings");
    // The contract's Money: below 10 billion. 99,999,999,999,999 is far over; 10,000,000,000 is on it.
    await type("account-form-balance", "99999999999999");
    await save();
    expect(screen.getByText("Enter an amount below £10,000,000,000.")).toBeOnTheScreen();
    await type("account-form-balance", "10000000000");
    await save();
    expect(screen.getByText("Enter an amount below £10,000,000,000.")).toBeOnTheScreen();
    expect(posts(api)).toEqual([]);
    await type("account-form-balance", "9999999999.99");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ balance: 9_999_999_999.99 });
  });

  it("a minus amount owed says plainly it cannot be below £0 (S8 device check)", async () => {
    const api = fakeApi(routes(household()));
    await form(api, { kind: "add" });
    await type("account-form-name", "Card");
    await choose("account-form-type", "Credit Card");
    await type("account-form-balance", "-500");
    await save();
    expect(
      screen.getByText("An amount owed cannot be below £0. Enter it without a minus sign."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(posts(api)).toEqual([]);
  });

  it("Home or property with a mortgage and a value adds both through the pair route", async () => {
    const api = fakeApi(
      routes(household([{ name: "Current account", type: "Current", balance: 100, nov: 100 }]), {
        "POST /accounts/home-pair": () => ({
          mortgage: { id: ID },
          property: { id: "9a7b6c5d-1e2f-4a3b-8c9d-0e1f2a3b4c5d" },
        }),
      }),
    );
    await form(api, { kind: "add" });
    await choose("account-form-type", "Property");
    expect(screen.getByTestId("home-form-section-mortgage")).toBeOnTheScreen();
    await type("home-form-name", "Home");
    await type("home-form-value", "300000");
    await press("home-form-has-mortgage");
    await type("home-form-owed", "200000");
    await save();
    const [call] = posts(api);
    expect(call?.path).toBe("/accounts/home-pair");
    expect(call?.body).toMatchObject({
      mortgage: { fields: { name: "Mortgage", balance: -200_000 } },
      property: { fields: { name: "Home", balance: 300_000 } },
    });
    expect(call?.idempotencyKey).toMatch(/:home$/);
  });

  it("buy to let's add starts on a rental, and saves the pair as let", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts/home-pair": pairSaved }));
    await form(api, { kind: "add", type: "Mortgage", subtype: "rental" });
    await type("home-form-name", "Flat 2");
    await type("home-form-value", "230000");
    await type("home-form-owed", "120000");
    await save();
    const [call] = posts(api);
    expect(call?.path).toBe("/accounts/home-pair");
    expect(call?.body).toMatchObject({
      mortgage: { fields: { accountSubtype: "btl_mortgage" } },
      property: { fields: { name: "Flat 2", accountSubtype: "rental" } },
    });
  });

  it("offers no rental kind for a new property while the landlord switch is off", async () => {
    await form(withPages(["accounts", "mortgage"]), { kind: "add", type: "Property" });
    await press("home-form-kind");
    expect(shown("home-form-kind-option-home")).toBe(true);
    expect(shown("home-form-kind-option-rental")).toBe(false);
  });

  it("offers the rental kind for a new property while the landlord switch is on", async () => {
    await form(withPages(["accounts", "mortgage", "landlord"]), { kind: "add", type: "Property" });
    await press("home-form-kind");
    expect(shown("home-form-kind-option-rental")).toBe(true);
  });

  it("an unreadable home figure is explained in the person's own currency", async () => {
    setDisplayCurrency("EUR");
    try {
      const api = fakeApi(routes(household(), { "POST /accounts": created }));
      await form(api, { kind: "add", type: "Property" });
      await type("home-form-name", "Flat");
      await type("home-form-value", "abc");
      await save();
      expect(screen.getByText(/in euros/)).toBeOnTheScreen();
      expect(screen.queryByText(/in pounds/)).toBeNull();
      expect(posts(api)).toHaveLength(0);
    } finally {
      setDisplayCurrency(null);
    }
  });

  it("Home or property with the mortgage switch off adds the property alone", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts/home-pair": pairSaved }));
    await form(api, { kind: "add" });
    await choose("account-form-type", "Property");
    await type("home-form-name", "Flat");
    await type("home-form-value", "250000");
    await save();
    expect(posts(api)).toHaveLength(1);
    const [call] = posts(api);
    expect(call?.path).toBe("/accounts/home-pair");
    expect(call?.body).toMatchObject({ property: { fields: { name: "Flat", balance: 250_000 } } });
    expect(call?.body).not.toHaveProperty("mortgage");
  });

  describe("a home whose save landed but whose answer was lost", () => {
    it("changed and saved again: the change goes to the saved home, never a second one", async () => {
      const api = landsUnheard();
      const props = await addHome(api, "Flat");
      await type("home-form-value", "260000");
      await save();
      expect(props.onSaved).toHaveBeenCalledTimes(1);
      expect(posts(api).at(-1)?.body).toEqual({
        property: { accountId: ID, fields: { balance: 260_000 } },
      });
    });

    it("answered after the form was opened again: the next save uses the same key", async () => {
      const answers: Array<() => void> = [];
      const api = fakeApi(
        routes(household(), {
          "POST /accounts/home-pair": () =>
            new Promise((resolve) => {
              answers.push(() => resolve(pairSaved()));
            }),
        }),
      );
      const left = await addHome(api, "Flat");
      await screen.unmount();
      await form(api, { kind: "add", type: "Property" });
      answers[0]?.();
      await settle();
      // The form that was left does not go back a second time, over this one.
      expect(left.onSaved).not.toHaveBeenCalled();
      await type("home-form-name", "Flat");
      await type("home-form-value", "250000");
      await save();
      const [first, second] = posts(api);
      expect(second?.idempotencyKey).toBe(first?.idempotencyKey);
      answers[1]?.();
      await settle();
    });

    it("opened again and added differently: says one was saved, and adds nothing", async () => {
      const api = landsUnheard();
      await addHome(api, "Flat");
      await screen.unmount();
      const props = await addHome(api, "Cottage");
      const keys = () => posts(api).map((c) => c.idempotencyKey);
      expect(keys()).toEqual([keys()[0], keys()[0]]);
      expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.savedEarlier);
      await save();
      expect(keys()).toHaveLength(2);
      expect(props.onSaved).not.toHaveBeenCalled();
      await screen.unmount();
      // Told, and opened again: this one is another home.
      await addHome(api, "Cottage");
      expect(keys()).toHaveLength(3);
      expect(keys()[2]).not.toBe(keys()[0]);
    });
  });

  it("joint ownership shows with partner mode; the share is sent, and 0 is refused", async () => {
    const h = household();
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => ({ ...h.profile, partnerMode: true }),
        "POST /accounts": created,
      }),
    );
    await form(api, { kind: "add" });
    await type("account-form-name", "Joint savings");
    await choose("account-form-type", "Saving");
    await type("account-form-balance", "8000");
    await choose("account-form-ownership", "joint");
    // A joint account's balance is the whole of it, and the field says so.
    expect(
      screen.getByText("This is the whole balance. Your share is 50% of it."),
    ).toBeOnTheScreen();
    await type("account-form-share", "0");
    await save();
    expect(
      screen.getByText("Enter your share as a whole percentage from 1 to 99."),
    ).toBeOnTheScreen();
    expect(posts(api)).toEqual([]);
    await type("account-form-share", "40");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ ownership: "joint", sharePercent: 40 });
  });

  it("no ownership choice on a new account without partner mode", async () => {
    await form(fakeApi(routes(household())), { kind: "add" });
    await choose("account-form-type", "Saving");
    expect(screen.queryByTestId("account-form-ownership")).toBeNull();
  });

  it("clears field errors as fields become valid and recomputes errors when the account type changes", async () => {
    const api = fakeApi(routes(household()));
    await form(api, { kind: "add" });
    // Errors never show before the first refused save, even after switching type or clearing Name.
    await choose("account-form-type", "Credit Card");
    await type("account-form-name", "Card");
    await type("account-form-name", "");
    expect(screen.queryByText("Enter a name for this account.")).toBeNull();
    expect(screen.queryByText("Enter the amount owed. Use 0 if nothing is owed.")).toBeNull();
    expect(screen.queryByTestId("account-form-alert")).toBeNull();

    await save();
    expect(screen.getByText("Enter a name for this account.")).toBeOnTheScreen();
    expect(screen.getByText("Enter the amount owed. Use 0 if nothing is owed.")).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(
      "Some details need changing. Each one says what to change.",
    );

    // Typing a name clears only the name error; the balance error remains.
    await type("account-form-name", "Holiday fund");
    expect(screen.queryByText("Enter a name for this account.")).toBeNull();
    expect(screen.getByText("Enter the amount owed. Use 0 if nothing is owed.")).toBeOnTheScreen();

    // Switching to Savings recomputes the balance error into non-owed wording.
    await choose("account-form-type", "Saving");
    expect(screen.queryByText("Enter the amount owed. Use 0 if nothing is owed.")).toBeNull();
    expect(screen.getByText("Enter the balance. Use 0 if it is empty.")).toBeOnTheScreen();

    // Typing a valid balance clears both the balance error and the top alert.
    await type("account-form-balance", "500");
    expect(screen.queryByText("Enter the balance. Use 0 if it is empty.")).toBeNull();
    expect(screen.queryByTestId("account-form-alert")).toBeNull();
  });

  it("gives no error buzz as the fix-the-fields message goes and comes back while typing", async () => {
    jest.mocked(notificationAsync).mockClear();
    await form(fakeApi(routes(household())), { kind: "add" });
    await choose("account-form-type", "Saving");
    await type("account-form-balance", "500");
    await save();
    expect(screen.getByTestId("account-form-alert")).toBeOnTheScreen();
    await type("account-form-name", "Holiday fund");
    expect(screen.queryByTestId("account-form-alert")).toBeNull();
    await type("account-form-name", "");
    expect(screen.getByTestId("account-form-alert")).toBeOnTheScreen();
    expect(notificationAsync).not.toHaveBeenCalled();
  });

  it("recomputes negative balance errors in both directions when switching account types", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" });
    await choose("account-form-type", "Credit Card");
    await type("account-form-name", "Card");
    await type("account-form-balance", "-500");
    await save();
    expect(
      screen.getByText("An amount owed cannot be below £0. Enter it without a minus sign."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-alert")).toBeOnTheScreen();

    // Switching to Saving makes -500 valid, clears the error and alert, and saves -500.
    await choose("account-form-type", "Saving");
    expect(
      screen.queryByText("An amount owed cannot be below £0. Enter it without a minus sign."),
    ).toBeNull();
    expect(screen.queryByTestId("account-form-alert")).toBeNull();
    await save();
    expect(posts(api)[0]?.body).toMatchObject({ type: "Saving", balance: -500 });
  });
});

describe("AccountForm: loading", () => {
  afterEach(() => jest.useRealTimers());

  it("nothing for 200 ms while the accounts load, then a busy placeholder", async () => {
    jest.useFakeTimers();
    const { ui } = withApi(
      <AccountFormScreen
        open={{ kind: "add" }}
        onSaved={jest.fn()}
        onDeleted={jest.fn()}
        onCancel={jest.fn()}
        onBackToAccounts={jest.fn()}
      />,
      fakeApi(routes(household(), { "GET /accounts": () => new Promise(() => {}) })).client,
    );
    await render(ui);
    expect(screen.queryByTestId("account-form-skeleton")).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(250));
    expect(screen.getByTestId("account-form-skeleton")).toBeOnTheScreen();
    expect(screen.queryByTestId("account-form")).toBeNull();
  });
});

describe("AccountForm: edit and delete", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("an edit that changes only the name sends only the name, with If-Match", async () => {
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => ({ id }) }));
    const props = await form(api, { kind: "edit", id });
    expect(screen.getByTestId("header-title")).toHaveTextContent("Edit account");
    expect(screen.getByTestId("account-form-name").props.value).toBe("Credit card");
    await type("account-form-name", "Travel card");
    await save();
    expect(posts(api)).toEqual([
      {
        method: "PATCH",
        path: `/accounts/${id}`,
        body: { name: "Travel card" },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("an edit with nothing changed sends nothing and closes", async () => {
    const h = household();
    const api = fakeApi(routes(h));
    const props = await form(api, { kind: "edit", id: h.idOf("Credit card") });
    await save();
    expect(posts(api)).toEqual([]);
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("a pension pot is marked past with web's Pot status, and only the status is sent (S12)", async () => {
    const h = household();
    const id = h.idOf("Workplace pension");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => ({ id }) }));
    await form(api, { kind: "edit", id });
    expect(screen.getByText("Pot status")).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-pot-status-detail")).toHaveTextContent(
      "Active workplace or personal pension",
    );
    await press("account-form-pot-status-past");
    expect(screen.getByTestId("account-form-pot-status-detail")).toHaveTextContent(
      "Previous employer or frozen pot",
    );
    // A past pot takes no regular payment: the field says so and takes nothing.
    expect(
      screen.getByText(
        "Past pots take no regular payments. Their value can still change with investment returns.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-monthly").props.editable).toBe(false);
    await save();
    expect(posts(api)).toEqual([
      {
        method: "PATCH",
        path: `/accounts/${id}`,
        body: { isCurrent: false },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
  });

  it("a saved past pot switched to current starts its monthly amount empty, as web (S12)", async () => {
    const h = household();
    const id = h.idOf("Workplace pension");
    const pot = h.accounts.find((a) => a.id === id);
    Object.assign(pot ?? {}, { isCurrent: false, monthlyContribution: 200 });
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => ({ id }) }));
    await form(api, { kind: "edit", id });
    expect(screen.getByTestId("account-form-pot-status-detail")).toHaveTextContent(
      "Previous employer or frozen pot",
    );
    await press("account-form-pot-status-current");
    const monthly = screen.getByTestId("account-form-monthly");
    expect(monthly.props.editable).toBe(true);
    expect(monthly.props.value ?? "").toBe("");
    await save();
    // Only the status: the old stored amount is not restored and sent.
    expect(posts(api)).toEqual([
      {
        method: "PATCH",
        path: `/accounts/${id}`,
        body: { isCurrent: true },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
  });

  it("no other type has a pot status", async () => {
    const h = household();
    await form(fakeApi(routes(h)), { kind: "edit", id: h.idOf("Credit card") });
    expect(screen.queryByTestId("account-form-pot-status")).toBeNull();
  });

  it("allows editing an overdrawn Current account (-50) and changing its type to Credit Card (web parity)", async () => {
    const h = household([{ name: "Overdrawn current", type: "Current", balance: -50 }]);
    const id = h.idOf("Overdrawn current");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => ({ id }) }));
    const props = await form(api, { kind: "edit", id });
    await choose("account-form-type", "Credit Card");
    await save();
    expect(
      screen.queryByText("An amount owed cannot be below £0. Enter it without a minus sign."),
    ).toBeNull();
    expect(posts(api)).toEqual([
      {
        method: "PATCH",
        path: `/accounts/${id}`,
        body: { type: "Credit Card" },
        ifMatch: `"${NOW().toISOString()}"`,
      },
    ]);
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("editing a current account converted from an Overdraft keeps it a current account", async () => {
    const h = household([{ name: "Bank overdraft", type: "Current", balance: -300 }]);
    const id = h.idOf("Bank overdraft");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => ({ id }) }));
    await form(api, { kind: "edit", id });
    expect(screen.getByTestId("account-form-type").props.accessibilityLabel).toBe(
      "Account type, Current account",
    );
    expect(screen.getByLabelText("Balance")).toBeOnTheScreen();
    await type("account-form-name", "Bank overdraft 2");
    await save();
    expect(posts(api)[0]?.body).toEqual({ name: "Bank overdraft 2" });
  });

  it("a 412 says it changed somewhere else and keeps what was typed", async () => {
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("client", 412) }));
    const props = await form(api, { kind: "edit", id });
    await type("account-form-name", "Travel card");
    await save();
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    );
    expect(screen.getByTestId("account-form-name").props.value).toBe("Travel card");
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it("after a 412 the next save sends the version read again", async () => {
    const h = household();
    const id = h.idOf("Credit card");
    const NEWER = "2026-11-21T08:30:00.000Z";
    let version = NOW().toISOString();
    let tries = 0;
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => h.accounts.map((a) => ({ ...a, updatedAt: version })),
        [`PATCH /accounts/${id}`]: () => {
          tries += 1;
          if (tries === 1) {
            // Changed somewhere else: the saved version moves on and this save is refused.
            version = NEWER;
            fail("client", 412);
          }
          return { id };
        },
      }),
    );
    const props = await form(api, { kind: "edit", id });
    await type("account-form-name", "Travel card");
    await save();
    await settle();
    await save();
    const patches = posts(api).map((c) => c.ifMatch);
    expect(patches).toEqual([`"${NOW().toISOString()}"`, `"${NEWER}"`]);
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("a delete leaves the form at once, never showing the account as not found", async () => {
    jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
      void buttons?.[1]?.onPress?.();
    });
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(
      routes(h, {
        [`DELETE /accounts/${id}`]: () => ({ success: true }),
        // The list read after the delete never answers: the form must not wait for it.
        "GET /accounts": (() => {
          let first = true;
          return () => {
            if (first) {
              first = false;
              return h.accounts;
            }
            return new Promise(() => {});
          };
        })(),
      }),
    );
    const props = await form(api, { kind: "edit", id });
    await press("account-form-delete");
    await settle();
    expect(props.onDeleted).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("We cannot find that account.")).toBeNull();
  });

  it.each([
    ["account-form-save", "Credit card"],
    ["account-form-delete", "Credit card"],
    ["account-form-save", "Home"],
    ["account-form-delete", "Home"],
  ])("%s on %s answered after the form was left does not leave again", async (button, name) => {
    jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    const h = withHome();
    const id = h.idOf(name);
    const answers: Array<() => void> = [];
    const late = async (answer: unknown) =>
      await new Promise((resolve) => {
        answers.push(() => resolve(answer));
      });
    const api = fakeApi(
      routes(h, {
        [`PATCH /accounts/${id}`]: async () => await late({ id }),
        [`DELETE /accounts/${id}`]: async () => await late({ success: true }),
        "POST /accounts/home-pair": async () => await late(pairSaved()),
        "POST /accounts/home-pair/delete": async () => await late({ success: true }),
      }),
    );
    const props = await form(api, { kind: "edit", id });
    await type(name === "Home" ? "home-form-name" : "account-form-name", "Renamed");
    await press(button);
    await settle();
    expect(answers).toHaveLength(1);
    await screen.unmount();
    answers[0]?.();
    await settle();
    expect(props.onSaved).not.toHaveBeenCalled();
    expect(props.onDeleted).not.toHaveBeenCalled();
  });

  it("delete asks first, saying what is removed; Cancel sends nothing", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(routes(h, { [`DELETE /accounts/${id}`]: () => ({ success: true }) }));
    const props = await form(api, { kind: "edit", id });
    await press("account-form-delete");
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alert.mock.calls[0] ?? [];
    expect(title).toBe("Delete Credit card?");
    expect(message).toBe(
      "Its balance history will be deleted too. This cannot be undone. To keep the history, close the account instead.",
    );
    expect(buttons?.map((b) => b.text)).toEqual(["Cancel", "Delete Credit card"]);
    await act(async () => {
      await buttons?.[0]?.onPress?.();
    });
    expect(posts(api)).toEqual([]);

    await press("account-form-delete");
    const again = alert.mock.calls[1]?.[2];
    await act(async () => {
      await again?.[1]?.onPress?.();
    });
    await settle();
    expect(posts(api)).toEqual([{ method: "DELETE", path: `/accounts/${id}`, body: undefined }]);
    expect(props.onDeleted).toHaveBeenCalledTimes(1);
  });

  it("an account that is not in the list says so with Back to accounts", async () => {
    const props = await form(fakeApi(routes(household())), { kind: "edit", id: ID });
    expect(screen.getByText("We cannot find that account.")).toBeOnTheScreen();
    // The account page's not-found card, its one way back outlined.
    expect(screen.getByTestId("account-form-not-found-card")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Back to accounts" })).toBeOnTheScreen();
    await press("account-form-back");
    expect(props.onBackToAccounts).toHaveBeenCalledTimes(1);
  });

  it("a debt turned into something owned says what that does to net worth", async () => {
    const h = household();
    await form(fakeApi(routes(h)), { kind: "edit", id: h.idOf("Credit card") });
    expect(screen.queryByTestId("account-form-type-flips-sign")).toBeNull();
    await choose("account-form-type", "Saving");
    expect(screen.getByTestId("account-form-type-flips-sign")).toHaveTextContent(
      /rises by twice its balance/,
    );
  });
});

/** The household with a home and its mortgage, linked unless `linked` is false. */
const withHome = ({ linked = true, extraMortgage = false } = {}) => {
  const h = household([
    { name: "Home", type: "Property", balance: 300_000, oct: 300_000 },
    ...SEEDS,
    ...(extraMortgage
      ? [{ name: "Second charge", type: "Mortgage" as const, balance: -20_000, oct: -20_000 }]
      : []),
  ]);
  const homeId = h.idOf("Home");
  for (const a of h.accounts) {
    if (linked && a.type === "Mortgage") {
      a.linkedAccountId = homeId;
    }
  }
  return h;
};

describe("AccountForm: a home and its mortgage, one form (owner, 10 December 2026)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the Mortgage page's add opens the home form with the mortgage switched on", async () => {
    await form(fakeApi(routes(household())), { kind: "add", type: "Mortgage" });
    expect(screen.getByTestId("home-form-has-mortgage").props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByTestId("home-form-owed")).toBeOnTheScreen();
  });

  it("editing the mortgage opens the combined form with its home; a rename saves in one call", async () => {
    const h = withHome();
    const mortgageId = h.idOf("Mortgage");
    const propertyId = h.idOf("Home");
    const api = fakeApi(
      routes(h, {
        "POST /accounts/home-pair": () => ({
          property: { id: propertyId },
          mortgage: { id: mortgageId },
        }),
      }),
    );
    const props = await form(api, { kind: "edit", id: mortgageId });
    expect(screen.getByTestId("home-form-name").props.value).toBe("Home");
    expect(screen.getByTestId("home-form-mortgage-name").props.value).toBe("Mortgage");
    // A saved mortgage has no switch: it is deleted on purpose, never switched off.
    expect(screen.queryByTestId("home-form-has-mortgage")).toBeNull();
    expect(screen.getByTestId("home-form-delete-mortgage")).toBeOnTheScreen();
    await type("home-form-mortgage-name", "Home loan");
    await save();
    const calls = posts(api);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.path).toBe("/accounts/home-pair");
    expect(calls[0]?.body).toMatchObject({
      mortgage: {
        accountId: mortgageId,
        expectedUpdatedAt: NOW().toISOString(),
        fields: { name: "Home loan" },
      },
    });
    // The home is already linked and unchanged, so it is not sent.
    expect(calls[0]?.body).not.toHaveProperty("property");
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("one answer for a home and its mortgage changes both", async () => {
    const h = withHome();
    const ids = { property: h.idOf("Home"), mortgage: h.idOf("Mortgage") };
    const api = fakeApi(
      routes(h, {
        "POST /accounts/home-pair": () => ({
          property: { id: ids.property },
          mortgage: { id: ids.mortgage },
        }),
      }),
    );
    await form(api, { kind: "edit", id: ids.property });
    // Saved before the question was asked, so it starts off.
    expect(screen.getByTestId("home-form-held-before")).not.toBeChecked();
    expect(screen.queryByTestId("home-form-mortgage-held-before")).toBeNull();
    await press("home-form-held-before");
    await save();
    expect(posts(api)[0]?.body).toMatchObject({
      property: { fields: { heldBefore: true } },
      mortgage: { fields: { heldBefore: true } },
    });
  });

  it.each([
    ["after a 412 the next save sends the version read again", 412, true],
    ["after another failure the next save is the same request", 503, false],
  ])("%s", async (_name, status, sendsNewer) => {
    const h = withHome();
    const id = h.idOf("Home");
    const NEWER = "2026-11-21T08:30:00.000Z";
    let version = NOW().toISOString();
    let tries = 0;
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () => h.accounts.map((a) => ({ ...a, updatedAt: version })),
        "POST /accounts/home-pair": () => {
          tries += 1;
          if (tries === 1) {
            version = NEWER;
            fail(status === 412 ? "client" : "server", status);
          }
          return { property: { id }, mortgage: null };
        },
      }),
    );
    const props = await form(api, { kind: "edit", id });
    await type("home-form-name", "Cottage");
    await save();
    await settle();
    expect(props.onSaved).not.toHaveBeenCalled();
    await save();
    expect(posts(api).map((c) => c.body)).toEqual(
      [NOW().toISOString(), sendsNewer ? NEWER : NOW().toISOString()].map((expectedUpdatedAt) => ({
        property: { accountId: id, expectedUpdatedAt, fields: { name: "Cottage" } },
      })),
    );
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it("says to open the form again when a mortgage was moved elsewhere, and sends nothing more", async () => {
    const h = withHome();
    const id = h.idOf("Home");
    let moved = false;
    const api = fakeApi(
      routes(h, {
        "GET /accounts": () =>
          h.accounts.map((a) =>
            moved && a.type === "Mortgage" ? { ...a, linkedAccountId: h.idOf("Credit card") } : a,
          ),
        "POST /accounts/home-pair": () => {
          moved = true;
          return fail("client", 412);
        },
      }),
    );
    const props = await form(api, { kind: "edit", id });
    const read = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockClear();
    await type("home-form-name", "Cottage");
    await save();
    await settle();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(read.mock.calls).toEqual([[ACCOUNT_FORM.homeConflict]]);
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.homeConflict);
    await save();
    expect(posts(api)).toHaveLength(1);
    expect(screen.getByTestId("account-form-alert")).toHaveTextContent(ACCOUNT_FORM.homeConflict);
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it("Delete names both rows and deletes the pair in one call", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const h = withHome();
    const mortgageId = h.idOf("Mortgage");
    const propertyId = h.idOf("Home");
    const api = fakeApi(
      routes(h, { "POST /accounts/home-pair/delete": () => ({ success: true }) }),
    );
    const props = await form(api, { kind: "edit", id: propertyId });
    await press("account-form-delete");
    const [title, message, buttons] = alert.mock.calls[0] ?? [];
    expect(title).toBe("Delete Home and Mortgage?");
    expect(message).toBe(
      "Both balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.",
    );
    expect(buttons?.map((b) => b.text)).toEqual(["Cancel", "Delete both"]);
    await act(async () => {
      await buttons?.[1]?.onPress?.();
    });
    await settle();
    expect(posts(api)).toEqual([
      expect.objectContaining({
        path: "/accounts/home-pair/delete",
        body: { propertyId, mortgageIds: [mortgageId] },
      }),
    ]);
    expect(props.onDeleted).toHaveBeenCalledTimes(1);
  });

  it("an unlinked home opens alone: an unchanged save links nothing, Delete names only it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const h = withHome({ linked: false });
    const propertyId = h.idOf("Home");
    const api = fakeApi(
      routes(h, { "POST /accounts/home-pair/delete": () => ({ success: true }) }),
    );
    const props = await form(api, { kind: "edit", id: propertyId });
    expect(screen.queryByTestId("home-form-mortgage-name")).toBeNull();
    await save();
    expect(posts(api)).toEqual([]);
    expect(props.onSaved).toHaveBeenCalledTimes(1);
    await press("account-form-delete");
    const [title, , buttons] = alert.mock.calls[0] ?? [];
    expect(title).toBe("Delete Home?");
    await act(async () => {
      await buttons?.[1]?.onPress?.();
    });
    await settle();
    expect(posts(api)).toEqual([
      expect.objectContaining({ path: "/accounts/home-pair/delete", body: { propertyId } }),
    ]);
  });

  it("a home with two mortgages names the other, and Delete names and deletes all three", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const h = withHome({ extraMortgage: true });
    const propertyId = h.idOf("Home");
    const api = fakeApi(
      routes(h, { "POST /accounts/home-pair/delete": () => ({ success: true }) }),
    );
    await form(api, { kind: "edit", id: propertyId });
    expect(screen.getByTestId("home-form-other-mortgages")).toHaveTextContent(
      "Second charge is also on this property. Edit it from its own row.",
    );
    await press("account-form-delete");
    const [title, message, buttons] = alert.mock.calls[0] ?? [];
    expect(title).toBe("Delete Home, Mortgage and Second charge?");
    expect(message).toBe(
      "All three balance histories will be deleted too. This cannot be undone. To keep them, close the accounts instead.",
    );
    expect(buttons?.map((b) => b.text)).toEqual(["Cancel", "Delete all three"]);
    await act(async () => {
      await buttons?.[1]?.onPress?.();
    });
    await settle();
    expect(posts(api)).toEqual([
      expect.objectContaining({
        path: "/accounts/home-pair/delete",
        body: { propertyId, mortgageIds: [h.idOf("Mortgage"), h.idOf("Second charge")] },
      }),
    ]);
  });

  it("treats a negative typed balance as no mortgage balance in the equity line", async () => {
    await form(fakeApi(routes(household())), { kind: "add", type: "Mortgage" });
    await type("home-form-value", "300000");
    await type("home-form-owed", "-5000");
    // A balance below 0 counts as none: 300,000 - 0 = 300,000, never 300,000 + 5,000.
    expect(screen.getByTestId("home-form-equity")).toHaveTextContent(/£300,000/);
    expect(screen.getByTestId("home-form-equity")).not.toHaveTextContent(/£305,000/);
  });

  it("Delete the mortgage asks first and removes only the mortgage", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const h = withHome();
    const mortgageId = h.idOf("Mortgage");
    const propertyId = h.idOf("Home");
    const api = fakeApi(
      routes(h, { "POST /accounts/home-pair/delete": () => ({ success: true }) }),
    );
    await form(api, { kind: "edit", id: propertyId });
    await press("home-form-delete-mortgage");
    const [title, message] = alert.mock.calls[0] ?? [];
    expect(title).toBe("Delete Mortgage?");
    expect(message).toBe(
      "Its balance history will be deleted too. The property stays. This cannot be undone. To keep the history, close the account instead.",
    );
    const buttons = alert.mock.calls[0]?.[2];
    await act(async () => {
      await buttons?.[1]?.onPress?.();
    });
    await settle();
    expect(posts(api)).toEqual([
      expect.objectContaining({
        path: "/accounts/home-pair/delete",
        body: { mortgageIds: [mortgageId] },
      }),
    ]);
  });
});

describe("AccountForm left open when the connection drops (E12 S7 follow-up)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("keeps what was typed, turns Save off and says saving needs a connection", async () => {
    const api = fakeApi(routes(household(), { "POST /accounts": created }));
    await form(api, { kind: "add" }, true);
    expect(screen.getByTestId("account-form-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    await type("account-form-name", "Holiday fund");
    expect(screen.getByTestId("account-form-name").props.value).toBe("Holiday fund");
    const button = screen.getByTestId("account-form-save");
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    await save();
    expect(posts(api)).toEqual([]);
  });

  it("a delete confirmed after the connection drops sends nothing", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(routes(h, { [`DELETE /accounts/${id}`]: () => ({ success: true }) }));
    const screenAt = (offline: boolean) => (
      <AccountFormScreen
        open={{ kind: "edit", id }}
        offline={offline}
        onSaved={jest.fn()}
        onDeleted={jest.fn()}
        onCancel={jest.fn()}
        onBackToAccounts={jest.fn()}
      />
    );
    const queryClient = withApi(screenAt(false), api.client).queryClient;
    const wrap = (offline: boolean) => (
      <ThemeProvider scheme="light">
        <ApiProvider client={api.client} queryClient={queryClient}>
          {screenAt(offline)}
        </ApiProvider>
      </ThemeProvider>
    );
    const { rerender } = await render(wrap(false));
    await screen.findByTestId("account-form");
    await press("account-form-delete");
    const buttons = alert.mock.calls[0]?.[2];
    await act(async () => rerender(wrap(true)));
    await act(async () => {
      await buttons?.[1]?.onPress?.();
    });
    await settle();
    expect(posts(api)).toEqual([]);
  });

  it("edit: Delete is off too, and Cancel still closes", async () => {
    const h = household();
    const id = h.accounts[0]?.id ?? "";
    const props = await form(fakeApi(routes(h)), { kind: "edit", id }, true);
    expect(screen.getByTestId("account-form-delete").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await press("account-form-cancel");
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});

async function keptForm(open: Open, api: ReturnType<typeof fakeApi>) {
  const phone = memoryOutboxDevice();
  const queryClient = testQueryClient();
  const onSaved = jest.fn();
  const { ui } = withApi(
    <OutboxProvider device={phone.device} api={null} queryClient={queryClient} offline>
      <AccountFormScreen
        onSaved={onSaved}
        onDeleted={jest.fn()}
        onCancel={jest.fn()}
        onBackToAccounts={jest.fn()}
        open={open}
        offline
        savesLater
        header={(title) => <Text testID="header-title">{title}</Text>}
      />
    </OutboxProvider>,
    api.client,
    queryClient,
  );
  await render(ui);
  await screen.findByTestId("account-form");
  return { phone, onSaved };
}

describe("AccountForm edits kept on this phone while offline (11 December 2026)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("edit: Save keeps the change on the phone with the version read and the value it replaced; nothing is sent", async () => {
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(routes(h));
    const { phone, onSaved } = await keptForm({ kind: "edit", id }, api);
    expect(screen.getByTestId("account-form-later")).toHaveTextContent(OFFLINE_EDITS.formNote);
    // Deleting needs Flump: still off.
    expect(screen.getByTestId("account-form-delete").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await type("account-form-name", "Travel card");
    await save();
    expect(posts(api)).toEqual([]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(phone.saved()).toEqual([
      expect.objectContaining({
        kind: "account.update",
        target: id,
        body: { name: "Travel card" },
        base: { name: "Credit card" },
        version: NOW().toISOString(),
      }),
    ]);
  });

  it("add: a new account still needs a connection, so Save stays off", async () => {
    const api = fakeApi(routes(household()));
    const { phone } = await keptForm({ kind: "add" }, api);
    expect(screen.getByTestId("account-form-offline")).toHaveTextContent(SAVE_NEEDS_CONNECTION);
    expect(screen.getByTestId("account-form-save").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(phone.saved()).toEqual([]);
  });
});

/** The section headers' titles, in the order they show. */
const headings = () => screen.queryAllByRole("header").map((h) => String(h.props.children));

/**
 * Each header and its fields share one group with the fields' 16 point gap (`density.gap`), and
 * the groups sit 36 points apart (`page.section`), as web's sections: no header in the fields' gap.
 */
function expectSectioned(headerIds: ReadonlyArray<string>) {
  const groups = headerIds.map((id) => screen.getByTestId(id).parent);
  for (const group of groups) {
    expect(group).toHaveStyle({ gap: spacing["density.gap"] });
    // The header is the first thing in its group, with the fields after it.
    expect(group?.children[0]).toBe(screen.getByTestId(headerIds[groups.indexOf(group)] ?? ""));
    expect(group?.children.length).toBeGreaterThan(1);
  }
  expect(new Set(groups).size).toBe(groups.length);
  const stack = groups[0]?.parent;
  expect(stack).toHaveStyle({ gap: spacing["page.section"] });
  for (const group of groups) {
    expect(group?.parent).toBe(stack);
  }
}

describe("AccountForm: titled sections, as web's", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("a current account has the account, what it is worth and its overdraft, each a header", async () => {
    await form(fakeApi(routes(household())), { kind: "add" });
    expect(headings()).toEqual(["About the account", "Balance", "Overdraft"]);
    expect(screen.getByTestId("account-form-section-about")).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-section-amount")).toBeOnTheScreen();
    expect(screen.getByTestId("account-form-section-overdraft")).toBeOnTheScreen();
  });

  it("each header opens its own group, a wider gap apart than its fields (phone look, PR 1191)", async () => {
    await form(fakeApi(routes(household())), { kind: "add" });
    expectSectioned(["account-form-section-about", "account-form-section-amount"]);
    await choose("account-form-type", "Property");
    expectSectioned(["home-form-section-about", "home-form-section-worth"]);
  });

  it("a credit card's amount is what you owe, with no ownership without partner mode", async () => {
    await form(fakeApi(routes(household())), { kind: "add" });
    await choose("account-form-type", "Credit Card");
    expect(headings()).toEqual(["About the account", "What you owe"]);
  });

  it("ownership has its own section with partner mode", async () => {
    const h = household();
    await form(
      fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, partnerMode: true }) })),
      { kind: "add" },
    );
    await choose("account-form-type", "Saving");
    expect(headings()).toEqual(["About the account", "What it is worth", "Who it belongs to"]);
  });

  it("Home or property has the property, its worth and the mortgage, each a header", async () => {
    await form(
      fakeApi(
        routes(household([{ name: "Current account", type: "Current", balance: 100, nov: 100 }])),
      ),
      { kind: "add" },
    );
    await choose("account-form-type", "Property");
    expect(headings()).toEqual(["About the property", "What it is worth", "Mortgage"]);
  });
});

const inIreland = () =>
  fakeApi(
    routes(household(), {
      "GET /user-profile": () => ({
        ...household().profile,
        country: "IE",
        enabledPages: ["accounts", "mortgage", "landlord"],
      }),
    }),
  );

describe("AccountForm outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("adding offers no student loan, ISA or buy to let kind", async () => {
    await form(inIreland(), { kind: "add" });
    await settle();
    await press("account-form-type");
    expect(shown("account-form-type-option-Loan")).toBe(true);
    expect(shown("account-form-type-option-Student Loan")).toBe(false);
    await press("account-form-type-option-Saving");
    await press("account-form-kind");
    expect(shown("account-form-kind-option-easy_access")).toBe(true);
    expect(screen.queryByText(/ISA/)).toBeNull();
  });

  it("a joint account made a pension names no ISA", async () => {
    const h = household();
    const id = h.idOf("Credit card");
    const api = fakeApi(
      routes(h, {
        "GET /user-profile": () => ({ ...h.profile, country: "IE", partnerMode: true }),
        "GET /accounts": () =>
          h.accounts.map((a) =>
            a.id === id ? { ...a, type: "Saving", ownership: "joint", sharePercent: 50 } : a,
          ),
      }),
    );
    await form(api, { kind: "edit", id });
    await choose("account-form-type", "Pension");
    expect(screen.getByTestId("account-form-becomes-sole")).toHaveTextContent(
      "A pension is held in one name, so this account will be saved as sole.",
    );
  });
});
