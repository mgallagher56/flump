import type { AccountListResponse } from "@flump/api-contract";
import { SECTION_INTRO_CLOSE, SECTION_INTRO_COPY } from "@flump/copy/intro";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Linking, StyleSheet, Platform } from "react-native";
import { Button } from "../../components/Button/Button";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useAccountWrites } from "../../data/accountWrites";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { renterHousehold } from "../../features/budget/budgetTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import { ownerHousehold } from "../../features/mortgage/mortgageTestData";
import { taxRecord } from "../../features/tax/selfAssessmentTestData";
import { FocusedScreen } from "../../navigation/screenFocus";
import { ShellContext } from "../../navigation/shell";
import { savedFrom } from "../../testing/bodies";
import { propHandler } from "../../testing/hostTree";
import { memoryOutboxDevice } from "../../testing/outboxDevice";
import { styleOf } from "../../testing/pageLayout";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { refreshControl } from "../../testing/refresh";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Mortgage } from "./Mortgage";
import type { MortgageWebLinks } from "./Mortgage";

type Account = AccountListResponse[number];

/** The website's pages (placeholder addresses). */
const LINKS: MortgageWebLinks = {
  btlProperties: { url: "https://app.test.invalid/app/mortgage", exact: true },
};

type Api = ReturnType<typeof fakeApi>;

async function mortgage(
  api: Api,
  {
    offline = false,
    scheme = "light",
    openRateChange = false,
  }: { offline?: boolean; scheme?: "light" | "dark"; openRateChange?: boolean } = {},
) {
  const props = {
    onRateChangeOpened: jest.fn(),
    onSignOut: jest.fn(),
    onAddMortgage: jest.fn(),
    onOpenAccounts: jest.fn(),
    onOpenOverpayOrSave: jest.fn(),
    onOpenEstimates: jest.fn(),
  };
  const { ui } = withApi(
    <ThemeProvider scheme={scheme}>
      <ShellContext.Provider value={{ offline } as never}>
        <Mortgage
          {...props}
          openRateChange={openRateChange}
          marketingOrigin="https://m.test.invalid"
          links={LINKS}
          now={NOW}
        />
      </ShellContext.Provider>
    </ThemeProvider>,
    api.client,
  );
  await render(ui);
  return props;
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

/** The home owner's hero, read out as one item. */
const OWNER_HERO = "Monthly payment, £1,250, Fixed until Jul 2028";

/** The drawn tree as text, without the refresh control's owner chain (it holds every token). */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "refreshControl" || key === "_owner") {
      return;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) {
        return;
      }
      seen.add(value);
    }
    return value;
  });
}

const inForm = (id: string) => screen.getByTestId(`mortgage-edit-${id}`);
const retype = async (id: string, text: string) => {
  await user().clear(inForm(id));
  await user().type(inForm(id), text);
};
const saveForm = async () => {
  await user().press(inForm("save"));
  await settle();
};
const openEdit = async () => {
  await screen.findByLabelText(OWNER_HERO);
  await user().press(screen.getByTestId("mortgage-details-edit"));
};
const sentBy = (api: Api) =>
  api.calls.filter((c) => c.method !== "GET").map((c) => [`${c.method} ${c.path}`, c.body]);

function storing(h: ReturnType<typeof ownerHousehold>, extra: Parameters<typeof routes>[1] = {}) {
  let accounts = h.accounts;
  const patches = Object.fromEntries(
    h.accounts.map((a) => [
      `PATCH /accounts/${a.id}`,
      (body: unknown) => {
        const next = savedFrom(accounts.find((row) => row.id === a.id) ?? a, body);
        accounts = accounts.map((row) => (row.id === a.id ? next : row));
        return next;
      },
    ]),
  );
  return fakeApi(routes(h, { "GET /accounts": () => accounts, ...patches, ...extra }));
}

const openZone = async () => {
  await settle();
  await user().press(screen.getByTestId("mortgage-what-if-zone-toggle"));
};

function testIdsInOrder(): Array<string> {
  const ids: Array<string> = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") {
      return;
    }
    const n = node as { props?: { testID?: string }; children?: Array<unknown> };
    if (n.props?.testID) {
      ids.push(n.props.testID);
    }
    for (const child of n.children ?? []) {
      walk(child);
    }
  };
  const json = screen.toJSON();
  for (const root of Array.isArray(json) ? json : [json]) {
    walk(root);
  }
  return ids;
}

/** Ids for the added mortgages, in the contract's UUID form. */
const BTL_ID = "00000000-0000-4000-8000-000000000001";
const SECOND_ID = "00000000-0000-4000-8000-000000000002";

/** The home owner plus a second residential mortgage, "Second charge", £30,000 owed at £400 a month. */
const ownerWithSecondMortgage = () =>
  ownerHousehold({
    accounts: (rows) => [
      ...rows,
      {
        ...(rows.find((a) => a.type === "Mortgage") as Account),
        id: SECOND_ID,
        name: "Second charge",
        balance: -30_000,
        monthlyContribution: 400,
        fixedRateEndDate: null,
      },
    ],
  });

/** The owner's mortgage with some fields changed. */
const withMortgage = (fields: Partial<Account>) =>
  ownerHousehold({
    accounts: (rows) => rows.map((a) => (a.type === "Mortgage" ? { ...a, ...fields } : a)),
  });

beforeAll(async () => {
  await mortgage(fakeApi(routes(ownerHousehold())));
  await screen.findByTestId("mortgage-hero");
  screen.unmount();
}, 30_000);

/** The owner's home and a cottage, neither marked as the home and the mortgage linked to neither. */
const withTwoPossibleHomes = (rows: ReadonlyArray<Account>): Array<Account> =>
  rows.flatMap((a) => {
    if (a.type === "Mortgage") {
      return [{ ...a, linkedAccountId: null }];
    }
    if (a.type !== "Property") {
      return [a];
    }
    const home = { ...a, accountSubtype: null };
    return [home, { ...home, id: SECOND_ID, name: "Cottage" }];
  });

const FLAT_ID = "00000000-0000-4000-8000-0000000000a1";
const SECOND_FLAT_ID = "00000000-0000-4000-8000-0000000000b1";
const BTL_PROMPT =
  "Add rent in Self Assessment, linked to a property, to see that property's yield.";

/** The owner with a buy to let mortgage, the flat it is on and a second, unnamed flat. */
const landlord = () =>
  ownerHousehold({
    accounts: (rows) => {
      const home = rows.find((a) => a.type === "Property");
      const mortgageRow = rows.find((a) => a.type === "Mortgage");
      if (!home || !mortgageRow) {
        throw new Error("The owner household has a home and a mortgage");
      }
      return [
        ...rows,
        {
          ...mortgageRow,
          id: BTL_ID,
          name: "Flat mortgage",
          accountSubtype: "btl_mortgage",
          balance: -120_000,
          interestRate: 5,
          monthlyContribution: null,
          termMonths: 120,
          repaymentType: "interest-only",
          fixedRateEndDate: null,
          linkedAccountId: FLAT_ID,
        },
        { ...home, id: FLAT_ID, name: "Flat 2", accountSubtype: "rental", balance: 230_000 },
        { ...home, id: SECOND_FLAT_ID, name: "", accountSubtype: "rental", balance: 180_000 },
      ];
    },
  });

/** 1,150 a month from 6 April 2026, linked to the flat. */
const flatRent = taxRecord({
  id: "00000000-0000-4000-8000-000000000002",
  name: "Flat rent",
  source: "rental",
  type: "income",
  category: "rental_income",
  amount: 1150,
  frequency: "monthly",
  date: "2026-04-06",
  accountId: FLAT_ID,
});

/** Opens the Buy to let tab on the landlord's screen. */
async function openBtl() {
  await screen.findByLabelText(OWNER_HERO);
  await user().press(screen.getByTestId("mortgage-tabs-btl"));
  await screen.findByLabelText("Monthly payment, £500, Estimate");
  await settle();
}

const introSheet = () =>
  screen.queryByTestId("section-intro-sheet", { includeHiddenElements: true });

/** The landlord, with both switches on and only the tour seen. */
const unseen = () => {
  const h = landlord();
  return {
    ...h,
    profile: {
      ...h.profile,
      enabledPages: ["accounts", "budget", "mortgage", "landlord"],
      introsSeen: ["tour"],
    },
  };
};

const pensionGrowth = () => screen.getByLabelText("Pension growth each year");

describe("Mortgage", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("first-visit intros", () => {
    it("Home and mortgage first, then Landlord and buy to let, each saved as seen", async () => {
      const h = unseen();
      const api = fakeApi(
        routes(h, { "PATCH /user-profile": (body) => savedFrom(h.profile, body) }),
      );
      await mortgage(api);
      expect(
        await screen.findByRole("header", { name: SECTION_INTRO_COPY.mortgage.title }),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
      await settle();
      expect(
        screen.getByRole("header", { name: SECTION_INTRO_COPY.landlord.title }),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("button", { name: SECTION_INTRO_CLOSE }));
      await settle();
      expect(api.calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([
        { introsSeen: ["tour", "mortgage"] },
        { introsSeen: ["tour", "mortgage", "landlord"] },
      ]);
      expect(introSheet()).toBeNull();
    });

    it("the landlord intro's action opens the Buy to let tab and adds a buy to let mortgage", async () => {
      const base = unseen();
      const h = { ...base, profile: { ...base.profile, introsSeen: ["tour", "mortgage"] } };
      const api = fakeApi(
        routes(h, { "PATCH /user-profile": (body) => savedFrom(h.profile, body) }),
      );
      const props = await mortgage(api);
      await screen.findByRole("header", { name: SECTION_INTRO_COPY.landlord.title });
      // What iOS calls once the intro's sheet has finished closing.
      const finishedClosing = propHandler(introSheet() ?? undefined, "onDismiss");
      await user().press(screen.getByRole("button", { name: SECTION_INTRO_COPY.landlord.action }));
      await act(async () => finishedClosing());
      expect(props.onAddMortgage.mock.calls).toEqual([["rental"]]);
      expect(await screen.findByLabelText("Monthly payment, £500, Estimate")).toBeOnTheScreen();
    });

    it("shows no landlord intro while that switch is off", async () => {
      const base = unseen();
      const h = {
        ...base,
        profile: { ...base.profile, enabledPages: ["mortgage"], introsSeen: ["tour", "mortgage"] },
      };
      await mortgage(fakeApi(routes(h)));
      await screen.findByLabelText(OWNER_HERO);
      expect(introSheet()).toBeNull();
    });
  });

  describe("phone equals web", () => {
    it("the home owner's figures are what web's Mortgage page shows for the same rows", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      // By hand (personas.ts HOMEOWNER): the saved payment of 1,250 is the hero; the fixed rate
      // ends 2028-07-20, so "Fixed until Jul 2028".
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      // The strip of three: the balance 186,000, the rate 4.5% and loan to value
      // 186,000 / 310,000 = 0.6, so 60%.
      expect(screen.getByLabelText("Remaining balance, £186,000")).toBeOnTheScreen();
      expect(screen.getByLabelText("Interest rate, 4.5%")).toBeOnTheScreen();
      expect(screen.getByLabelText("Loan to value, 60%")).toBeOnTheScreen();
      // Your details: 218 months is 18 years 2 months.
      expect(screen.getByLabelText("Years left, 18 years 2 months")).toBeOnTheScreen();
      // The bar, said once: 310,000 - 186,000 = 124,000.
      expect(screen.getAllByLabelText("Your equity, £124,000")).toHaveLength(1);
      expect(screen.getByLabelText("Mortgage account, Residential mortgage")).toBeOnTheScreen();
      expect(screen.getByText("Saved. Last updated November 2026")).toBeOnTheScreen();
    });

    it("loan to value's tip says how lenders use it, as a general fact", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await user().press(screen.getByRole("button", { name: "About Loan to value" }));
      expect(
        screen.getByText(
          "Your mortgage balance divided by the home value you saved. Lenders often group mortgage rates into loan to value bands, and each lender sets its own.",
        ),
      ).toBeOnTheScreen();
    });

    it("the renter: web's neutral No mortgage added, which assumes nothing", async () => {
      const props = await mortgage(fakeApi(routes(renterHousehold())));
      expect(await screen.findByText("No mortgage added")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "If you have a mortgage, add it to see your payment and when the term ends.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByText("£0")).toBeNull();
      expect(screen.queryByTestId("mortgage-hero")).toBeNull();
      // The description is the empty state's, so the header does not repeat it.
      expect(
        screen.queryByText(
          "What you owe on your mortgage, what it costs each month and when the term ends.",
        ),
      ).toBeNull();
      await user().press(screen.getByRole("button", { name: "Add a mortgage" }));
      expect(props.onAddMortgage).toHaveBeenCalledTimes(1);
      // A residential page's add starts the property as a home.
      expect(props.onAddMortgage).toHaveBeenCalledWith("home");
    });

    it("shows the prototype's sections in its order", async () => {
      await mortgage(fakeApi(routes(withMortgage({ fixedRateEndDate: "2027-03-20" }))));
      await screen.findByTestId("mortgage-hero");
      const order = [
        "mortgage-estimates",
        "mortgage-hero",
        "mortgage-figures",
        "mortgage-equity-bar",
        "mortgage-over-time",
        "mortgage-fixed-rate",
        "mortgage-details",
        "mortgage-cost",
        "mortgage-notice",
        "mortgage-what-if-zone",
      ];
      expect(testIdsInOrder().filter((id) => order.includes(id))).toEqual(order);
      // The title is the header's page title (AppHeader), not repeated in the page.
      expect(screen.queryByRole("header", { name: "Your mortgage" })).toBeNull();
    });
  });

  describe("states", () => {
    it("loading: nothing at first, then the hero's blocks after 200ms", async () => {
      let answer: (rows: unknown) => void = () => undefined;
      const h = ownerHousehold();
      await mortgage(
        fakeApi(
          routes(h, {
            "GET /accounts": () =>
              new Promise((r) => {
                answer = r;
              }),
          }),
        ),
      );
      await settle();
      expect(screen.queryByTestId("mortgage-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(250));
      expect(screen.getByLabelText("Loading your mortgage")).toBeOnTheScreen();
      await act(async () => answer(h.accounts));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("details say a mortgage, but no account: web's second empty wording", async () => {
      const h = renterHousehold();
      await mortgage(fakeApi(routes({ ...h, profile: { ...h.profile, hasMortgage: true } })));
      expect(await screen.findByText("No mortgage account added")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Add mortgage account" })).toBeOnTheScreen();
    });

    it("partial: at most two plain figures, the one prompt and Add mortgage details", async () => {
      const h = withMortgage({ termMonths: null });
      await mortgage(fakeApi(routes(h)));
      // No term: the balance and the rate are saved; the payment needs the years left too.
      expect(await screen.findByLabelText("Remaining balance, £186,000")).toBeOnTheScreen();
      expect(screen.getByLabelText("Interest rate, 4.5%")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Add your years left to see when the term ends and what overpaying would change",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-hero")).toBeNull();
      expect(screen.queryByTestId("mortgage-what-if-zone")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Add mortgage details" }));
      expect(inForm("balance")).toHaveDisplayValue("186,000");
      expect(inForm("years")).toHaveDisplayValue("");
    });

    it("no home value: Add your home's value opens the mortgage's own form, not Accounts", async () => {
      const h = ownerHousehold({
        accounts: (rows) =>
          rows
            .filter((a) => a.type !== "Property")
            .map((a) => (a.type === "Mortgage" ? { ...a, linkedAccountId: null } : a)),
      });
      const api = fakeApi(
        routes(h, {
          "POST /accounts/home-pair": () => ({ property: { id: SECOND_ID }, mortgage: null }),
        }),
      );
      const props = await mortgage(api);
      await user().press(await screen.findByTestId("mortgage-add-value"));
      expect(props.onOpenAccounts).not.toHaveBeenCalled();
      await user().type(inForm("home-value"), "325000");
      await saveForm();
      const [[path, body] = []] = sentBy(api);
      expect(path).toBe("POST /accounts/home-pair");
      expect(body).toMatchObject({
        property: {
          fields: { name: "Home (your estimate)", balance: 325_000, accountSubtype: "home" },
        },
        mortgage: { accountId: h.idOf("Residential mortgage") },
      });
      expect(await screen.findByText("Saved home value")).toBeOnTheScreen();
    });

    it("two possible homes: Choose your home asks which, and saves the one chosen", async () => {
      const h = ownerHousehold({ accounts: withTwoPossibleHomes });
      const api = storing(h);
      await mortgage(api);
      await user().press(await screen.findByRole("button", { name: "Choose your home" }));
      expect(screen.queryByTestId("mortgage-edit-home-value")).toBeNull();
      await user().press(inForm("property"));
      await user().press(inForm(`property-option-${SECOND_ID}`));
      await saveForm();
      expect(sentBy(api)).toEqual([
        [`PATCH /accounts/${h.idOf("Residential mortgage")}`, { linkedAccountId: SECOND_ID }],
      ]);
      expect(await screen.findByText("Saved property")).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Choose your home" })).toBeNull();
    });

    it("two possible homes and the mortgage saved on a rental: the choice moves it to the home", async () => {
      const h = ownerHousehold({
        accounts: (rows) => {
          const homes = withTwoPossibleHomes(rows);
          return homes.flatMap((a) => {
            if (a.type === "Mortgage") {
              return [{ ...a, linkedAccountId: FLAT_ID }];
            }
            return a.name === "Cottage"
              ? [a, { ...a, id: FLAT_ID, name: "Flat", accountSubtype: "rental" as const }]
              : [a];
          });
        },
      });
      const api = storing(h);
      await mortgage(api);
      await user().press(await screen.findByRole("button", { name: "Choose your home" }));
      await user().press(inForm("property"));
      expect(screen.queryByTestId(`mortgage-edit-property-option-${FLAT_ID}`)).toBeNull();
      await user().press(inForm(`property-option-${SECOND_ID}`));
      await saveForm();
      expect(sentBy(api)).toEqual([
        [`PATCH /accounts/${h.idOf("Residential mortgage")}`, { linkedAccountId: SECOND_ID }],
      ]);
    });

    it("a joint mortgage's payment says it is the whole loan", async () => {
      await mortgage(fakeApi(routes(withMortgage({ ownership: "joint", sharePercent: 50 }))));
      expect(
        await screen.findByLabelText(/^Monthly payment, £1,250, Whole loan\./),
      ).toBeOnTheScreen();
    });

    it("no saved payment: the balance is the hero and the estimate sits in the strip", async () => {
      await mortgage(fakeApi(routes(withMortgage({ monthlyContribution: null }))));
      expect(
        await screen.findByLabelText("Remaining balance, £186,000, Fixed until Jul 2028"),
      ).toBeOnTheScreen();
      // The engine's repayment on 186,000 at 4.5% over 218 months: £1,250.47, shown £1,250.
      expect(screen.getByLabelText("Monthly payment, £1,250, Estimate")).toBeOnTheScreen();
    });

    it("the fixed rate line within six months, and Try a rate change opens the zone on it", async () => {
      await mortgage(fakeApi(routes(withMortgage({ fixedRateEndDate: "2027-03-20" }))));
      await screen.findByTestId("mortgage-hero");
      // 20 November 2026 to 20 March 2027 is 4 whole months.
      expect(
        screen.getByText(
          "Your fixed rate ends in 4 months. After a fixed rate ends, the rate your lender charges can change.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-what-if-rate")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Try a rate change" }));
      expect(screen.getByTestId("mortgage-what-if-rate")).toBeOnTheScreen();
    });

    it("from Mortgage estimates' link: the what-if opens on its rate change tool, and the request is taken once", async () => {
      const props = await mortgage(fakeApi(routes(ownerHousehold())), { openRateChange: true });
      await screen.findByTestId("mortgage-hero");
      expect(
        screen.getByRole("button", { name: "Hide estimate" }).props.accessibilityState,
      ).toMatchObject({ expanded: true });
      expect(screen.getByTestId("mortgage-what-if-rate")).toBeOnTheScreen();
      expect(props.onRateChangeOpened).toHaveBeenCalledTimes(1);
    });

    it("after the request is acted on, choosing another mortgage starts its what-if closed again", async () => {
      const h = ownerWithSecondMortgage();
      await mortgage(fakeApi(routes(h)), { openRateChange: true });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.getByTestId("mortgage-what-if-rate")).toBeOnTheScreen();
      await user().press(screen.getByTestId("mortgage-picker"));
      await user().press(screen.getByTestId(`mortgage-picker-option-${SECOND_ID}`));
      expect(
        await screen.findByLabelText("Monthly payment, £400, Repayment mortgage"),
      ).toBeOnTheScreen();
      // The zone remounted for the second mortgage: closed, not reopened by the old request.
      expect(screen.queryByTestId("mortgage-what-if-rate")).toBeNull();
      expect(screen.queryByRole("button", { name: "Hide estimate" })).toBeNull();
    });

    it("with no request, the what-if starts closed on overpayment and nothing is taken", async () => {
      const props = await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByTestId("mortgage-hero");
      expect(screen.queryByTestId("mortgage-what-if-rate")).toBeNull();
      expect(screen.queryByRole("button", { name: "Hide estimate" })).toBeNull();
      expect(props.onRateChangeOpened).not.toHaveBeenCalled();
    });

    it("a failed read is an error with Try again, never No mortgage added", async () => {
      let down = true;
      const h = ownerHousehold();
      await mortgage(
        fakeApi(
          routes(h, { "GET /accounts": () => (down ? fail("unavailable", 503) : h.accounts) }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("mortgage-error")).toBeOnTheScreen();
      expect(screen.queryByText("No mortgage added")).toBeNull();
      down = false;
      await user().press(screen.getByTestId("mortgage-retry"));
      await act(async () => jest.advanceTimersByTimeAsync(500));
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("terms not agreed: the terms screen", async () => {
      await mortgage(
        fakeApi(
          routes(ownerHousehold(), {
            "GET /accounts": () => fail("forbidden", 403, "terms_not_accepted"),
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(
        screen.getByRole("header", {
          name: "Please check our terms and privacy notice",
        }),
      ).toBeOnTheScreen();
    });

    it("out of step: a profile value this version cannot read is an error, not the connection", async () => {
      const h = ownerHousehold();
      await mortgage(
        fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, hasMortgage: "yes" }) })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("mortgage-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("offline: the saved figures with no Edit; the what-if stays", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())), { offline: true });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-details-edit")).toBeNull();
      expect(screen.getByTestId("mortgage-what-if-zone-toggle")).toBeOnTheScreen();
    });
  });

  describe("two kinds, two of a kind", () => {
    it("Residential and Buy to let tabs only when both exist; the buy to let tab reads its own", async () => {
      const h = ownerHousehold({
        accounts: (rows) => [
          ...rows,
          {
            ...(rows.find((a) => a.type === "Mortgage") as Account),
            id: BTL_ID,
            name: "Flat mortgage",
            accountSubtype: "btl_mortgage",
            balance: -120_000,
            interestRate: 5,
            monthlyContribution: null,
            termMonths: 120,
            repaymentType: "interest-only",
            fixedRateEndDate: null,
          },
        ],
      });
      await mortgage(fakeApi(routes(h)));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      // Web names the tabs with aria-label only: read as Property type, in a visually hidden box.
      expect(
        StyleSheet.flatten(screen.getByTestId("mortgage-tabs-label").props.style),
      ).toMatchObject({ position: "absolute", width: 1, height: 1, overflow: "hidden" });
      await user().press(screen.getByTestId("mortgage-tabs-btl"));
      // Interest-only: 120,000 x 5% / 12 = 500 a month, worked out, not saved.
      expect(await screen.findByLabelText("Monthly payment, £500, Estimate")).toBeOnTheScreen();
      expect(screen.getByLabelText("Type, Buy to let")).toBeOnTheScreen();
      expect(
        screen.getByRole("link", { name: "Your buy to let properties on the website" }),
      ).toBeOnTheScreen();
    });

    it("no tabs with one kind only", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      expect(screen.queryByTestId("mortgage-tabs")).toBeNull();
      expect(screen.queryByTestId("mortgage-picker")).toBeNull();
    });

    it("two residential mortgages: the picker above the hero, with web's option words", async () => {
      const h = ownerWithSecondMortgage();
      await mortgage(fakeApi(routes(h)));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      const ids = testIdsInOrder();
      expect(ids.indexOf("mortgage-picker")).toBeLessThan(ids.indexOf("mortgage-hero"));
      await user().press(screen.getByTestId("mortgage-picker"));
      await user().press(screen.getByTestId(`mortgage-picker-option-${SECOND_ID}`));
      // The second mortgage's own saved payment, with its repayment type in place of a fix end.
      expect(
        await screen.findByLabelText("Monthly payment, £400, Repayment mortgage"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Mortgage account, Second charge")).toBeOnTheScreen();
    });

    it("the chosen mortgage deleted elsewhere gives way to the one that is left", async () => {
      const h = ownerWithSecondMortgage();
      let accounts = h.accounts;
      await mortgage(fakeApi(routes(h, { "GET /accounts": () => accounts })));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      await user().press(screen.getByTestId("mortgage-picker"));
      await user().press(screen.getByTestId(`mortgage-picker-option-${SECOND_ID}`));
      await screen.findByLabelText("Monthly payment, £400, Repayment mortgage");
      accounts = h.accounts.filter((a) => a.id !== SECOND_ID);
      await act(async () => {
        await refreshControl()?.onRefresh();
      });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });
  });

  describe("the what-if", () => {
    const PENSION_TOOL = "mortgage-what-if-tool-beside-pension";
    it("overpaying beside a pension opens with its area on, reads the saved pay and says it is unverified", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await openZone();
      expect(screen.queryByText(/Unverified estimate\./)).toBeNull();
      await user().press(screen.getByTestId(PENSION_TOOL));
      expect(screen.getByText(/Unverified estimate\./)).toBeOnTheScreen();
      // The one amount is the zone's own.
      await user().type(screen.getByLabelText("Less take-home pay each month"), "200");
      expect(screen.getByTestId("mortgage-what-if-beside-pension-pension")).toBeOnTheScreen();
      await user().press(screen.getByTestId("mortgage-what-if-tool-overpayment"));
      expect(screen.getByTestId("mortgage-what-if-overpay-extra").props.value).toBe("200");
    });

    it("shows a note of its own only while the pension tool is open: the page's is above", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await openZone();
      const zoneNote = /^mortgage-what-if-zone-notice(-lead)?$/;
      expect(screen.getByTestId("mortgage-notice")).toBeOnTheScreen();
      expect(screen.queryByTestId(zoneNote)).toBeNull();
      await user().press(screen.getByTestId(PENSION_TOOL));
      expect(screen.getByTestId(zoneNote)).toBeOnTheScreen();
      await user().press(screen.getByTestId("mortgage-what-if-tool-rate-change"));
      expect(screen.queryByTestId(zoneNote)).toBeNull();
    });

    it("keeps what was typed when the tool changes and when the zone closes, until Reset", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await openZone();
      await user().press(screen.getByTestId(PENSION_TOOL));
      await user().type(screen.getByLabelText("Less take-home pay each month"), "200");
      await user().clear(pensionGrowth());
      await user().type(pensionGrowth(), "8");
      await user().press(screen.getByTestId("mortgage-what-if-tool-rate-change"));
      await user().press(screen.getByTestId(PENSION_TOOL));
      expect(pensionGrowth().props.value).toBe("8");
      await user().press(screen.getByTestId("mortgage-what-if-zone-toggle"));
      await user().press(screen.getByTestId("mortgage-what-if-zone-toggle"));
      expect(pensionGrowth().props.value).toBe("8");
      await user().press(screen.getByText("Reset to saved figures"));
      expect(pensionGrowth().props.value).toBe("5");
    });

    it("offers Reset when only the pension tool's own inputs changed", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await openZone();
      await user().press(screen.getByTestId(PENSION_TOOL));
      expect(screen.queryByText("Reset to saved figures")).toBeNull();
      await user().clear(pensionGrowth());
      await user().type(pensionGrowth(), "8");
      await user().press(screen.getByText("Reset to saved figures"));
      expect(pensionGrowth().props.value).toBe("5");
      expect(screen.queryByText("Reset to saved figures")).toBeNull();
    });

    it("buy to let: the guidance note shows before the what-if is opened, and no cost section", async () => {
      await mortgage(fakeApi(routes(landlord())));
      await openBtl();
      expect(screen.getByTestId("mortgage-notice")).toBeOnTheScreen();
      expect(screen.getByTestId("mortgage-what-if-zone-toggle")).toBeCollapsed();
      expect(screen.queryByTestId("mortgage-cost")).toBeNull();
    });

    it("buy to let has no pension comparison", async () => {
      await mortgage(fakeApi(routes(landlord())));
      await openBtl();
      await openZone();
      expect(screen.getByTestId("mortgage-what-if-tool-rate-change")).toBeOnTheScreen();
      expect(screen.queryByTestId(PENSION_TOOL)).toBeNull();
    });

    it.each([
      ["its area is off", { "GET /features": () => ({ features: ["mortgage"] }) }],
      ["the areas cannot be read", { "GET /features": () => fail("server", 500) }],
    ])("no pension comparison when %s", async (_when, extra) => {
      await mortgage(fakeApi(routes(ownerHousehold(), extra)));
      await openZone();
      expect(screen.getByTestId("mortgage-what-if-tool-rate-change")).toBeOnTheScreen();
      expect(screen.queryByTestId(PENSION_TOOL)).toBeNull();
    });

    it("no pension comparison outside the UK", async () => {
      const h = ownerHousehold();
      await mortgage(
        fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, country: "IE" }) })),
      );
      await openZone();
      expect(screen.queryByTestId(PENSION_TOOL)).toBeNull();
    });

    it("starts closed; typed figures send no request and change no saved figure", async () => {
      const api = fakeApi(routes(ownerHousehold()));
      await mortgage(api);
      await screen.findByLabelText(OWNER_HERO);
      // Closed with web's summary, which repeats no figure the page shows above it.
      expect(
        screen.getByText("Starting from your saved mortgage figures, shown above."),
      ).toBeOnTheScreen();
      const sent = api.calls.length;
      const u = user();
      await u.press(screen.getByRole("button", { name: "Show estimate: overpay or a new rate" }));
      await u.type(screen.getByTestId("mortgage-what-if-overpay-extra"), "200");
      await settle();
      expect(screen.getByTestId("mortgage-what-if-overpay-row").props.children).toBe(
        "Monthly payment with the extra: £1,450",
      );
      await u.press(screen.getByTestId("mortgage-what-if-tool-rate-change"));
      await u.clear(screen.getByTestId("mortgage-what-if-rate-delta"));
      await u.type(screen.getByTestId("mortgage-what-if-rate-delta"), "2");
      await settle();
      expect(api.calls.length).toBe(sent);
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.getByLabelText("Remaining balance, £186,000")).toBeOnTheScreen();
      await u.press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(api.calls.length).toBe(sent);
    });

    it("Mortgage estimates opens, and the costs show with nothing pressed", async () => {
      const props = await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      const u = user();
      await u.press(screen.getByRole("link", { name: "Mortgage estimates" }));
      expect(props.onOpenEstimates).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
      expect(screen.getByRole("header", { name: "What your mortgage costs" })).toBeOnTheScreen();
      // The engine's cost over 218 months at 4.5%: 1,250.47 x 218 = 272,602 paid, 86,602 interest.
      expect(screen.getByLabelText("Total interest (estimate), £86,602")).toBeOnTheScreen();
      expect(screen.getByLabelText("Total to pay (estimate), £272,602")).toBeOnTheScreen();
      expect(screen.getByText("31.8% of the total is interest")).toBeOnTheScreen();
    });

    it("Overpay or save opens the app's own calculator, not the website (S14)", async () => {
      const props = await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await user().press(screen.getByRole("button", { name: /Show estimate/ }));
      jest.mocked(Linking.openURL).mockClear();
      await user().press(screen.getByRole("link", { name: "Overpay or save" }));
      expect(props.onOpenOverpayOrSave).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });
  });

  describe("Edit", () => {
    it("opens the mortgage's short form, and sends only what changed", async () => {
      const h = ownerHousehold();
      const api = storing(h);
      await mortgage(api);
      expect(screen.queryByTestId("mortgage-edit")).toBeNull();
      await openEdit();
      expect(screen.getByRole("header", { name: "Edit your mortgage details" })).toBeOnTheScreen();
      await retype("balance", "184000");
      await retype("rate", "4.2");
      await saveForm();
      expect(sentBy(api)).toEqual([
        [
          `PATCH /accounts/${h.idOf("Residential mortgage")}`,
          { balance: -184_000, interestRate: 4.2 },
        ],
      ]);
      expect(await screen.findByText("Saved balance and interest rate")).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-edit")).toBeNull();
      expect(screen.getByLabelText("Remaining balance, £184,000")).toBeOnTheScreen();
    });

    it("saves the home's value on the home, after the mortgage", async () => {
      const h = ownerHousehold();
      const api = storing(h);
      await mortgage(api);
      await openEdit();
      await retype("payment", "1300");
      await retype("home-value", "320000");
      await saveForm();
      expect(sentBy(api)).toEqual([
        [`PATCH /accounts/${h.idOf("Residential mortgage")}`, { monthlyContribution: 1300 }],
        [`PATCH /accounts/${h.idOf("Home")}`, { balance: 320_000 }],
      ]);
      expect(await screen.findByText("Saved monthly payment and home value")).toBeOnTheScreen();
    });

    it("an emptied balance, rate and home value stay as saved; an emptied payment is cleared", async () => {
      const h = ownerHousehold();
      const api = storing(h);
      await mortgage(api);
      await openEdit();
      for (const id of ["balance", "rate", "years", "months", "home-value", "payment"]) {
        await user().clear(inForm(id));
      }
      await saveForm();
      expect(sentBy(api)).toEqual([
        [`PATCH /accounts/${h.idOf("Residential mortgage")}`, { monthlyContribution: null }],
      ]);
    });

    it("nothing changed: sends nothing and says so", async () => {
      const api = storing(ownerHousehold());
      await mortgage(api);
      await openEdit();
      await saveForm();
      expect(sentBy(api)).toEqual([]);
      expect(await screen.findByText("No changes to save")).toBeOnTheScreen();
    });

    it("the home's value fails: says the mortgage was saved, and tries only the value again", async () => {
      const h = ownerHousehold();
      const home = h.idOf("Home");
      let down = true;
      const api = storing(h, {
        [`PATCH /accounts/${home}`]: (body: unknown) =>
          down
            ? fail("server", 500)
            : h.accounts.filter((a) => a.id === home).map((a) => savedFrom(a, body))[0],
      });
      await mortgage(api);
      await openEdit();
      await retype("balance", "184000");
      await retype("home-value", "320000");
      await saveForm();
      expect(inForm("alert")).toHaveTextContent(
        "We saved your mortgage details but could not save your home value. Try again.",
      );
      down = false;
      await saveForm();
      expect(sentBy(api)).toEqual([
        [`PATCH /accounts/${h.idOf("Residential mortgage")}`, { balance: -184_000 }],
        [`PATCH /accounts/${home}`, { balance: 320_000 }],
        [`PATCH /accounts/${home}`, { balance: 320_000 }],
      ]);
      expect(screen.queryByTestId("mortgage-edit")).toBeNull();
    });

    it("a refused save keeps what was typed", async () => {
      const h = ownerHousehold();
      await mortgage(
        storing(h, {
          [`PATCH /accounts/${h.idOf("Residential mortgage")}`]: () => fail("server", 500),
        }),
      );
      await openEdit();
      await retype("balance", "184000");
      await saveForm();
      expect(inForm("alert")).toBeOnTheScreen();
      expect(inForm("balance")).toHaveDisplayValue("184,000");
    });

    it("another mortgage chosen in the form: its own figures, and the page follows", async () => {
      const api = storing(ownerWithSecondMortgage());
      await mortgage(api);
      await openEdit();
      await retype("balance", "1");
      await user().press(inForm("account"));
      await user().press(inForm(`account-option-${SECOND_ID}`));
      expect(inForm("balance")).toHaveDisplayValue("30,000");
      expect(inForm("payment")).toHaveDisplayValue("400");
      await user().press(inForm("cancel"));
      expect(
        await screen.findByLabelText("Monthly payment, £400, Repayment mortgage"),
      ).toBeOnTheScreen();
      expect(sentBy(api)).toEqual([]);
    });

    it("another mortgage chosen in the form starts clean: Back closes it without asking", async () => {
      await mortgage(storing(ownerWithSecondMortgage()));
      await openEdit();
      const os = jest.replaceProperty(Platform, "OS", "android");
      await fireEvent.changeText(inForm("balance"), "1");
      await fireEvent(screen.getByTestId("mortgage-edit-sheet"), "requestClose");
      expect(screen.getByText("Discard your changes?")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
      await fireEvent.press(inForm("account"));
      await fireEvent.press(inForm(`account-option-${SECOND_ID}`));
      expect(inForm("balance")).toHaveDisplayValue("30,000");
      await fireEvent(screen.getByTestId("mortgage-edit-sheet"), "requestClose");
      os.restore();
      expect(screen.queryByText("Discard your changes?")).toBeNull();
      expect(screen.queryByTestId("mortgage-edit")).toBeNull();
    });

    it("the mortgage removed elsewhere while the form is open: it closes and says why", async () => {
      const h = ownerWithSecondMortgage();
      let accounts = h.accounts;
      const api = fakeApi(routes(h, { "GET /accounts": () => accounts }));
      await mortgage(api);
      await openEdit();
      await retype("balance", "184000");
      accounts = h.accounts.filter((a) => a.id !== h.idOf("Residential mortgage"));
      await act(async () => {
        await refreshControl()?.onRefresh();
      });
      expect(
        await screen.findByText(
          "We closed the form for this mortgage. It was removed or changed somewhere else, so your changes were not saved.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-edit")).toBeNull();
      expect(sentBy(api)).toEqual([]);
    });
  });

  describe("no finance shaming", () => {
    it.each([
      ["light", light],
      ["dark", dark],
    ] as const)(
      "no danger or warning colour in %s, the fixed rate line included",
      async (scheme, set) => {
        await mortgage(fakeApi(routes(withMortgage({ fixedRateEndDate: "2026-10-01" }))), {
          scheme,
        });
        expect(await screen.findByText(/^Your fixed rate has ended\./)).toBeOnTheScreen();
        const json = treeText();
        for (const token of [
          "status.danger.text",
          "status.danger.solid",
          "status.danger.bg",
          "status.warning.text",
          "status.warning.solid",
          "status.warning.bg",
        ] as const) {
          expect(json).not.toContain(JSON.stringify(set.colors[token]));
        }
        expect(json).not.toContain("m21.73 18-8-14");
      },
    );
  });

  describe("buy to let properties and their yields (S22 PR D)", () => {
    it("loan to value's tip names the property, with the same fact about lenders", async () => {
      await mortgage(fakeApi(routes(landlord())));
      await openBtl();
      await user().press(await screen.findByRole("button", { name: "About Loan to value" }));
      expect(
        screen.getByText(
          "Your buy to let mortgage balance divided by the property value you saved. Lenders often group mortgage rates into loan to value bands, and each lender sets its own.",
        ),
      ).toBeOnTheScreen();
    });

    it("online with records: each property with its yield from the linked rent", async () => {
      const props = await mortgage(
        fakeApi(routes(landlord(), { "GET /tax-records": () => [flatRent] })),
      );
      await openBtl();
      expect(
        await screen.findByRole("header", { name: "Your buy to let properties" }),
      ).toBeOnTheScreen();
      expect(screen.getByText("2 properties")).toBeOnTheScreen();
      // 2026/27 on 20 November 2026: 1,150 x 12 = 13,800; 13,800 / 230,000 = 6.0%.
      expect(screen.getByLabelText("Flat 2, Gross yield 6.0%")).toBeOnTheScreen();
      // The unnamed flat has no rent linked: web's fallback name, no yield, and the prompt.
      expect(screen.getByLabelText("Buy-to-let property")).toBeOnTheScreen();
      expect(screen.getByText(BTL_PROMPT)).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-btl-properties")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Edit on Accounts" }));
      expect(props.onOpenAccounts).toHaveBeenCalledTimes(1);
    });

    it("no rental property saved: adds it on the buy to let mortgage's own form", async () => {
      const h = ownerHousehold({
        accounts: (rows) => {
          const mortgageRow = rows.find((a) => a.type === "Mortgage");
          if (!mortgageRow) {
            throw new Error("The owner household has a mortgage");
          }
          return [
            ...rows,
            {
              ...mortgageRow,
              id: BTL_ID,
              name: "Flat mortgage",
              accountSubtype: "btl_mortgage",
              balance: -120_000,
              interestRate: 5,
              monthlyContribution: null,
              termMonths: 120,
              repaymentType: "interest-only",
              fixedRateEndDate: null,
              linkedAccountId: null,
            },
          ];
        },
      });
      const api = fakeApi(
        routes(h, {
          "GET /tax-records": () => [],
          "POST /accounts/home-pair": () => ({ property: { id: FLAT_ID }, mortgage: null }),
        }),
      );
      const props = await mortgage(api);
      await openBtl();
      expect(await screen.findByText("No rental property saved yet")).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Edit on Accounts" })).toBeNull();
      await user().press(screen.getByRole("button", { name: "Add the property you let" }));
      // The mortgage's form adds its property, linked and let: Accounts is not opened.
      await user().type(inForm("home-value"), "230000");
      await saveForm();
      const [[path, body] = []] = sentBy(api);
      expect(path).toBe("POST /accounts/home-pair");
      expect(body).toMatchObject({
        property: {
          fields: { name: "Buy-to-let property", balance: 230_000, accountSubtype: "rental" },
        },
        mortgage: { accountId: BTL_ID },
      });
      expect(await screen.findByText("Saved property value")).toBeOnTheScreen();
      expect(props.onOpenAccounts).not.toHaveBeenCalled();
    });

    it("online with no rent recorded: no yield, and web's prompt", async () => {
      await mortgage(fakeApi(routes(landlord(), { "GET /tax-records": () => [] })));
      await openBtl();
      expect(await screen.findByText(BTL_PROMPT)).toBeOnTheScreen();
      expect(screen.getByLabelText("Flat 2")).toBeOnTheScreen();
      expect(screen.queryByText(/^Gross yield/)).toBeNull();
    });

    it("the tax records fail to load: the website link, with no yield and no prompt", async () => {
      await mortgage(
        fakeApi(
          routes(landlord(), {
            "GET /tax-records": () => fail("server", 500),
          }),
        ),
      );
      await openBtl();
      expect(
        await screen.findByRole("link", { name: "Your buy to let properties on the website" }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-btl-overview")).toBeNull();
      expect(screen.queryByText(BTL_PROMPT)).toBeNull();
      await user().press(screen.getByTestId("mortgage-btl-properties"));
      expect(Linking.openURL).toHaveBeenCalledWith("https://app.test.invalid/app/mortgage");
    });

    it("offline: the website link, no yield, no prompt, and no tax records read", async () => {
      const api = fakeApi(routes(landlord(), { "GET /tax-records": () => [flatRent] }));
      await mortgage(api, { offline: true });
      await openBtl();
      expect(
        screen.getByRole("link", { name: "Your buy to let properties on the website" }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("mortgage-btl-overview")).toBeNull();
      expect(screen.queryByText(/^Gross yield/)).toBeNull();
      expect(screen.queryByText(BTL_PROMPT)).toBeNull();
      expect(api.calls.some((call) => call.path === "/tax-records")).toBe(false);
    });

    it("a residential mortgage reads no tax records", async () => {
      const api = fakeApi(routes(ownerHousehold(), { "GET /tax-records": () => [flatRent] }));
      await mortgage(api);
      await screen.findByLabelText(OWNER_HERO);
      await settle();
      expect(api.calls.some((call) => call.path === "/tax-records")).toBe(false);
    });
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
      await layOutScreen("mortgage", 839);
      expect(pageContentSide()).toBe(60);
      // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
      await layOutScreen("mortgage", 840);
      expect(pageContentSide()).toBe(40);
      await layOutScreen("mortgage", 1376);
      expect(pageContentSide()).toBe(88);
    });

    it("keeps a typed overpayment and the tool chosen as the tablet turns across 840, split from 840", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await layOutScreen("mortgage", 1024);
      const u = user();
      await u.press(screen.getByRole("button", { name: "Show estimate: overpay or a new rate" }));
      const extra = screen.getByTestId("mortgage-what-if-overpay-extra");
      await u.type(extra, "200");
      await settle();
      for (const width of [839, 840]) {
        await layOutScreen("mortgage", width);
        // Web's OverpaymentSimulator: the extra beside the outcome from 840 only.
        expect(
          viewStyle(screen.getByTestId("mortgage-what-if-overpay").props.style).flexDirection,
        ).toBe(width < 840 ? undefined : "row");
        expect(screen.getByTestId("mortgage-what-if-overpay-extra")).toBe(extra);
        expect(screen.getByTestId("mortgage-what-if-overpay-row").props.children).toBe(
          "Monthly payment with the extra: £1,450",
        );
      }
    });

    it("Your details two across and the costs three across from 840, as web's lists from sm", async () => {
      await mortgage(fakeApi(routes(ownerHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      for (const width of [839, 840]) {
        await layOutScreen("mortgage", width);
        // Under 840 one under another, as on a phone.
        expect(styleOf("mortgage-details-facts").flexWrap).toBe(width < 840 ? undefined : "wrap");
        expect(styleOf("mortgage-details-years-left").width).toBe(width < 840 ? undefined : "50%");
        expect(styleOf("mortgage-cost-list").flexWrap).toBe(width < 840 ? undefined : "wrap");
        expect(styleOf("mortgage-cost-interest").width).toBe(
          width < 840 ? undefined : `${100 / 3}%`,
        );
      }
    });

    it("the partial state's card keeps to 720 on a wide page, as web's prompt", async () => {
      await mortgage(fakeApi(routes(withMortgage({ termMonths: null }))));
      expect(await screen.findByLabelText("Remaining balance, £186,000")).toBeOnTheScreen();
      await layOutScreen("mortgage", 1376);
      expect(viewStyle(screen.getByTestId("mortgage-prompt").props.style).maxWidth).toBe(720);
    });
  });
});

/** Whether the Mortgage page is in front, as the navigator would say (`FocusedScreen`). */
const mockFocus = { value: true };
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  useIsFocused: () => mockFocus.value,
}));

/** The edit form's save (a page of its own, on top of Mortgage), standing in beside the page. */
function EditFormSave({ id, updatedAt }: { id: string; updatedAt?: string }) {
  const writes = useAccountWrites();
  return (
    <Button
      label="Save from the edit form"
      onPress={() => void writes.update(id, { interestRate: 4.2 }, updatedAt)}
    />
  );
}

describe("Mortgage after an edit kept on this phone (review 16 December 2026)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFocus.value = true;
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("says the edit was kept once the edit form goes back to it, and not on a later visit", async () => {
    const h = ownerHousehold();
    const id = h.idOf("Residential mortgage");
    // The network is up; only the save finds Flump out of reach.
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("unavailable") }));
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    const tree = (page: boolean) =>
      withApi(
        <ThemeProvider scheme="light">
          <OutboxProvider
            device={phone.device}
            api={api.client}
            queryClient={queryClient}
            offline={false}
          >
            {page ? (
              <FocusedScreen>
                <Mortgage
                  onSignOut={jest.fn()}
                  onAddMortgage={jest.fn()}
                  onOpenAccounts={jest.fn()}
                  onOpenOverpayOrSave={jest.fn()}
                  onOpenEstimates={jest.fn()}
                  marketingOrigin="https://m.test.invalid"
                  links={LINKS}
                  now={NOW}
                />
              </FocusedScreen>
            ) : null}
            <EditFormSave id={id} />
          </OutboxProvider>
        </ThemeProvider>,
        api.client,
        queryClient,
      ).ui;
    const view = await render(tree(true));
    await settle();
    expect(screen.getByTestId("mortgage")).toBeOnTheScreen();
    // The edit form covers the page while it saves: nothing is said under it.
    mockFocus.value = false;
    await view.rerender(tree(true));
    await fireEvent.press(screen.getByRole("button", { name: "Save from the edit form" }));
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("mortgage-kept")).toBeNull();
    // Back on Mortgage: said there, once.
    mockFocus.value = true;
    await view.rerender(tree(true));
    await settle();
    expect(screen.getByTestId("mortgage-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    await view.rerender(tree(false));
    await view.rerender(tree(true));
    await settle();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("mortgage-kept")).toBeNull();
  });

  it("a save from the page's own form that is kept: the form closes and the page says it was kept", async () => {
    const h = ownerHousehold();
    const id = h.idOf("Residential mortgage");
    const api = fakeApi(routes(h, { [`PATCH /accounts/${id}`]: () => fail("unavailable") }));
    const phone = memoryOutboxDevice();
    const queryClient = testQueryClient();
    await render(
      withApi(
        <ThemeProvider scheme="light">
          <OutboxProvider
            device={phone.device}
            api={api.client}
            queryClient={queryClient}
            offline={false}
          >
            <FocusedScreen>
              <Mortgage
                onSignOut={jest.fn()}
                onAddMortgage={jest.fn()}
                onOpenAccounts={jest.fn()}
                onOpenOverpayOrSave={jest.fn()}
                onOpenEstimates={jest.fn()}
                marketingOrigin="https://m.test.invalid"
                links={LINKS}
                now={NOW}
              />
            </FocusedScreen>
          </OutboxProvider>
        </ThemeProvider>,
        api.client,
        queryClient,
      ).ui,
    );
    await settle();
    await user().press(screen.getByTestId("mortgage-details-edit"));
    await retype("rate", "4.2");
    await saveForm();
    expect(phone.saved()).toHaveLength(1);
    expect(screen.queryByTestId("mortgage-edit")).toBeNull();
    expect(screen.getByTestId("mortgage-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    expect(screen.queryByTestId("mortgage-saved-fields")).toBeNull();
  });
});

/** The owner with October's mortgage balance recorded too: 187,000 owed, then 186,000. */
function withOctober() {
  const h = ownerHousehold();
  const mortgageId = h.accounts.find((a) => a.type === "Mortgage")?.id;
  const november = h.details.find((d) => d.accountId === mortgageId && Number(d.month) === 11);
  if (!november) {
    throw new Error("The owner household records November");
  }
  return { ...h, details: [...h.details, { ...november, id: 9999, month: 10, value: -187_000 }] };
}

describe("Mortgage: your recorded balances (E30 v2 V3 on the phone)", () => {
  it("shows the closed section after Your details once the mortgage has two recorded months", async () => {
    await mortgage(fakeApi(routes(withOctober())));
    await screen.findByTestId("mortgage-hero");
    expect(screen.getByText("Your recorded balances")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("mortgage-history-toggle"));
    // From October's 187,000 at 4.5% (0.375% a month) less £1,250: 187,000 + 701.25 - 1,250 =
    // 186,451.25 scheduled for November; recorded 186,000 is 451.25 below, £451 in whole pounds.
    expect(
      screen.getByTestId("mortgage-history-schedule-difference").props.accessibilityLabel,
    ).toBe("Difference in November 2026, £451 below the schedule");
  });

  it("is left out with one recorded month", async () => {
    await mortgage(fakeApi(routes(ownerHousehold())));
    await screen.findByTestId("mortgage-hero");
    expect(screen.queryByText("Your recorded balances")).toBeNull();
  });
});

describe("outside the UK", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("keeps the mortgage and leaves out the UK estimates and Overpay or save", async () => {
    const h = ownerHousehold();
    await mortgage(
      fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, country: "IE" }) })),
    );
    expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
    await settle();
    expect(screen.queryByTestId("mortgage-estimates")).toBeNull();
    await user().press(
      screen.getByRole("button", { name: "Show estimate: overpay or a new rate" }),
    );
    expect(screen.getByTestId("mortgage-what-if-overpay-extra")).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Overpay or save" })).toBeNull();
  });

  it("opens no landlord intro, whatever switch was saved in the UK", async () => {
    const base = unseen();
    const profile = { ...base.profile, country: "IE", introsSeen: ["tour", "mortgage"] };
    await mortgage(fakeApi(routes({ ...base, profile })));
    await screen.findByLabelText(OWNER_HERO);
    await settle();
    expect(introSheet()).toBeNull();
  });
});
