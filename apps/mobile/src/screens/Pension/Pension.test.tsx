import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { fail, fakeApi, testQueryClient, withApi } from "../../data/fakeApi";
import { OutboxProvider } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import {
  emptyPensionHousehold,
  nearTaperHousehold,
  noSalaryHousehold,
  ownerPensionHousehold,
  pensionOnlyHousehold,
  selfEmployedHousehold,
  taperHousehold,
  unansweredHousehold,
} from "../../features/pension/pensionTestData";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { keptProfileEdit, memoryOutboxDevice } from "../../testing/outboxDevice";
import { pageActionsProbe } from "../../testing/pageActions";
import { styleOf } from "../../testing/pageLayout";
import { pageContentSide } from "../../testing/pageSide";
import { layOutScreen } from "../../testing/pageWidth";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Pension } from "./Pension";

type Api = ReturnType<typeof fakeApi>;

/** The signed-in shell, online unless asked. */
const shellFor = (offline: boolean): Shell => ({
  offline,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://m.test.invalid",
  webAppOrigin: null,
});

async function pension(
  api: Api,
  {
    offline = false,
    scheme = "light",
    phone,
  }: {
    offline?: boolean;
    scheme?: "light" | "dark";
    /** A phone that keeps changes made offline (`OutboxProvider`). */
    phone?: ReturnType<typeof memoryOutboxDevice>;
  } = {},
) {
  const props = {
    onSignOut: jest.fn(),
    onOpenPayDetails: jest.fn(),
    onAddPot: jest.fn(),
    onEditPot: jest.fn(),
    onOpenRetirement: jest.fn(),
    onOpenSelfAssessment: jest.fn(),
  };
  const probe = pageActionsProbe();
  const client = testQueryClient();
  const page = probe.wrap(
    <ThemeProvider scheme={scheme}>
      <ShellContext.Provider value={shellFor(offline)}>
        <Pension {...props} marketingOrigin="https://m.test.invalid" now={NOW} />
      </ShellContext.Provider>
    </ThemeProvider>,
  );
  const { ui, queryClient } = withApi(
    phone ? (
      <OutboxProvider
        device={phone.device}
        api={offline ? null : api.client}
        queryClient={client}
        offline={offline}
      >
        {page}
      </OutboxProvider>
    ) : (
      page
    ),
    api.client,
    client,
  );
  await render(ui);
  return { ...props, probe, queryClient };
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
const press = async (id: string) => {
  await fireEvent.press(screen.getByTestId(id));
};
const typeContribution = async (text: string) => {
  await fireEvent.changeText(screen.getByTestId("pension-what-if-input"), text);
  await settle();
};

/** The home owner's hero, read out as one item: the pot's 96,000 in one pot. */
const OWNER_HERO = "Total in your pots, £96,000, In 1 pension pot";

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

/** Every test id under a node, in drawing order. */
function collectIds(node: unknown, ids: Array<string>): void {
  if (!node || typeof node !== "object") {
    return;
  }
  const props: unknown = "props" in node ? node.props : null;
  if (props && typeof props === "object" && "testID" in props && typeof props.testID === "string") {
    ids.push(props.testID);
  }
  const children: unknown = "children" in node ? node.children : null;
  for (const child of Array.isArray(children) ? children : []) {
    collectIds(child, ids);
  }
}

function testIdsInOrder(): Array<string> {
  const ids: Array<string> = [];
  const json = screen.toJSON();
  for (const root of Array.isArray(json) ? json : [json]) {
    collectIds(root, ids);
  }
  return ids;
}

beforeAll(async () => {
  await pension(fakeApi(routes(ownerPensionHousehold())));
  await screen.findByTestId("pension-hero");
  await screen.unmount();
}, 30_000);

describe("Pension", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("phone equals web", () => {
    it("the home owner: the figures web's Pension page shows for the same rows", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.getByTestId("pension-over-time-chart").props.accessibilityLabel).toMatch(
        /a year from now, if the same keeps being paid in each month/,
      );
      // Going in (web's characterisation, by hand): 58,000 x (8% + 5%) / 12 = 628.33, £628.
      expect(
        screen.getByLabelText("Going in each month, £628, You and your employer"),
      ).toBeOnTheScreen();
      // One pot: its row has no balance, the hero shows it.
      expect(
        screen.getByLabelText("Workplace pension, Nothing besides what goes in from your salary"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Salary, £58,000 a year")).toBeOnTheScreen();
      // 58,000 x 8% / 12 = 386.67, about £387; 5% / 12 = 241.67, about £242.
      expect(screen.getByLabelText("You pay, 8% of salary, about £387 a month")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Employer pays, 5% of salary, about £242 a month"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Method, No salary sacrifice")).toBeOnTheScreen();
      // Rules: a year 628.33 x 12 = 7,540 paid in.
      await press("pension-rules-toggle");
      expect(
        screen.getByText("At your saved figures, £7,540 a year is paid in."),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("Your details say this is not paid by salary sacrifice."),
      ).toBeOnTheScreen();
      // The zone starts closed with web's line from the saved figures.
      expect(
        screen.getByText(
          "Starting from your contribution of 8% of your £58,000 salary, about £387 a month.",
        ),
      ).toBeOnTheScreen();
      // 58,000 is far below the alert band: no £100,000 line.
      expect(screen.queryByTestId("pension-trap-note")).toBeNull();
    });

    it("pension only: 5% and 4% of 32,000", async () => {
      await pension(fakeApi(routes(pensionOnlyHousehold())));
      expect(
        await screen.findByLabelText("Total in your pots, £9,000, In 1 pension pot"),
      ).toBeOnTheScreen();
      // 32,000 x 9% / 12 = 240; a year 2,880. 5% / 12 = 133.33, about £133.
      expect(
        screen.getByLabelText("Going in each month, £240, You and your employer"),
      ).toBeOnTheScreen();
      await press("pension-rules-toggle");
      expect(
        screen.getByText("At your saved figures, £2,880 a year is paid in."),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Starting from your contribution of 5% of your £32,000 salary, about £133 a month.",
        ),
      ).toBeOnTheScreen();
    });

    it("in the taper: two pots, employer NI passed on, a current pot's payment and the £100,000 line", async () => {
      await pension(fakeApi(routes(taperHousehold())));
      // Pots 150,000.40 + 40,000 = 190,000.40, shown £190,000.
      expect(
        await screen.findByLabelText("Total in your pots, £190,000, In 2 pension pots"),
      ).toBeOnTheScreen();
      // 112,000 x 10% / 12 = 933.33; employer NI 15% of 4,480 sacrificed = 672 a year, 56 a
      // month; the current pot's 200 counts, the past pot's 75 does not: 1,189.33, £1,189.
      expect(
        screen.getByLabelText(
          "Going in each month, £1,189, You, your employer and payments into your pots",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Workplace pot, £200 a month, £150,000")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Old pot, Past pot with nothing going in, £40,000"),
      ).toBeOnTheScreen();
      // Adjusted net income 112,000 - 4,480 = 107,520, less the 2,400 a year paid into the
      // current pot is 105,120: 5,120 above the taper start.
      expect(
        screen.getByText(
          "Your adjusted net income is above £100,000, where the Personal Allowance reduces.",
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId("pension-trap-contribution")).toHaveTextContent(
        "In this estimate, an extra contribution of £5,120 a year brings it back to that line.",
      );
    });
  });

  describe("the strip's prompt, never £0", () => {
    it("a salary with no rates: web's rates prompt; Add your rates opens the details form", async () => {
      await pension(fakeApi(routes(unansweredHousehold())));
      expect(
        await screen.findByText("Add your contribution rates to see what goes in each month"),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/Going in each month/)).toBeNull();
      expect(screen.getByText("Add a pension pot to see its value.")).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Add your rates" }));
      expect(screen.getByTestId("pension-details-form")).toBeOnTheScreen();
      // The zone line is web's own for an unset rate (0%), word for word.
      expect(
        screen.getByText(
          "Starting from your contribution of 0% of your £40,000 salary, about £0 a month.",
        ),
      ).toBeOnTheScreen();
    });

    it("no salary: the pot's own payment, and the zone asks for the salary with no input", async () => {
      await pension(fakeApi(routes(noSalaryHousehold())));
      // The current pot's £50 a month alone.
      expect(
        await screen.findByLabelText("Going in each month, £50, You and your employer"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "Add your salary in Profile to see the effect of a change on your take-home pay and your pot.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-what-if-input")).toBeNull();
      await press("pension-what-if-add-salary");
      expect(screen.getByTestId("pension-details-form")).toBeOnTheScreen();
    });
  });

  describe("the what-if", () => {
    it("starts closed; a typed contribution sends no request and changes no saved figure", async () => {
      const api = fakeApi(routes(ownerPensionHousehold()));
      await pension(api);
      await screen.findByLabelText(OWNER_HERO);
      expect(screen.queryByTestId("pension-what-if-input")).toBeNull();
      const sent = api.calls.length;
      await user().press(
        screen.getByRole("button", { name: "Show estimate: change your contribution" }),
      );
      // At the saved rate: No change, in words.
      expect(screen.getByTestId("pension-what-if-result-no-change")).toHaveTextContent("No change");
      await typeContribution("10");
      // 1,160 a year more at 40%: take-home -58 a month, +97 into the pension, relief £39.
      expect(screen.getByLabelText("Change in take-home pay, minus £58 a month")).toBeOnTheScreen();
      expect(screen.getByText("About £483 a month. Edited. Not saved.")).toBeOnTheScreen();
      expect(api.calls.length).toBe(sent);
      expect(screen.getByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Going in each month, £628, You and your employer"),
      ).toBeOnTheScreen();
      // Reset puts it back; still nothing sent.
      await user().press(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.getByTestId("pension-what-if-result-no-change")).toBeOnTheScreen();
      expect(api.calls.length).toBe(sent);
    });

    it("closed after a change, the summary names the illustration", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await press("pension-what-if-zone-toggle");
      await typeContribution("10");
      await press("pension-what-if-zone-toggle");
      expect(
        screen.getByText("Your illustration: a contribution of 10% instead of 8%."),
      ).toBeOnTheScreen();
    });

    it("half steps up to the engine's ceiling: 10.3 and 41 are refused, with no outcome beside the error", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await press("pension-what-if-zone-toggle");
      await typeContribution("10");
      await typeContribution("10.3");
      expect(
        screen.getByText("Enter a percentage from 0 to 40 in steps of 0.5."),
      ).toBeOnTheScreen();
      // No outcome or helper: 10% is not what the input holds.
      expect(screen.queryByTestId("pension-what-if-result")).toBeNull();
      expect(screen.queryByText(/Edited\. Not saved\./)).toBeNull();
      await typeContribution("41");
      expect(
        screen.getByText("Enter a percentage from 0 to 40 in steps of 0.5."),
      ).toBeOnTheScreen();
      // 40 itself is the ceiling, and 10.5 a half step.
      await typeContribution("40");
      expect(screen.queryByText(/in steps of 0.5/)).toBeNull();
      await typeContribution("10.5");
      expect(screen.queryByText(/in steps of 0.5/)).toBeNull();
    });

    it("unreadable words show the field error and no outcome; blank stays blank, at the saved rate", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await press("pension-what-if-zone-toggle");
      await typeContribution("10");
      expect(screen.getByLabelText("Change in take-home pay, minus £58 a month")).toBeOnTheScreen();
      await typeContribution("abc");
      expect(screen.queryByTestId("pension-what-if-result")).toBeNull();
      expect(
        screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
      ).toBeOnTheScreen();
      await typeContribution("");
      expect(
        screen.queryByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
      ).toBeNull();
      expect(screen.queryByText(/in steps of 0.5/)).toBeNull();
      expect(screen.getByTestId("pension-what-if-input")).toHaveDisplayValue("");
      expect(screen.getByTestId("pension-what-if-result-no-change")).toBeOnTheScreen();
    });

    it("a Scottish taxpayer in 2027/28: the refusal line in place of a figure", async () => {
      const h = ownerPensionHousehold();
      const api = fakeApi(routes({ ...h, profile: { ...h.profile, taxRegion: "SCOTLAND" } }));
      const props = {
        onSignOut: jest.fn(),
        onOpenPayDetails: jest.fn(),
        onAddPot: jest.fn(),
        onEditPot: jest.fn(),
        onOpenRetirement: jest.fn(),
        onOpenSelfAssessment: jest.fn(),
      };
      const { ui } = withApi(
        <ThemeProvider scheme="light">
          <ShellContext.Provider value={shellFor(false)}>
            <Pension
              {...props}
              marketingOrigin="https://m.test.invalid"
              now={() => new Date("2027-06-01T12:00:00Z")}
            />
          </ShellContext.Provider>
        </ThemeProvider>,
        api.client,
      );
      await render(ui);
      await screen.findByTestId("pension-hero");
      await press("pension-what-if-zone-toggle");
      await typeContribution("10");
      expect(screen.getByTestId("pension-what-if-result")).toHaveTextContent(/Scottish/);
      expect(screen.queryByTestId("pension-what-if-result-take-home")).toBeNull();
    });

    it("Model this contribution seeds 9% and opens the zone, saving nothing", async () => {
      const api = fakeApi(routes(taperHousehold()));
      await pension(api);
      await screen.findByTestId("pension-trap-model");
      const sent = api.calls.length;
      await press("pension-trap-model");
      // 4% + 5,120 / 112,000 x 100 = 8.571%, up to the half step: 9%.
      expect(screen.getByTestId("pension-what-if-input").props.value).toBe("9");
      expect(api.calls.length).toBe(sent);
      // A tax figure is shown beside the £100,000 line: the notice leads with Unverified estimate.
      // "Guidance, not advice" is above, under the balance line.
      expect(screen.getByTestId("pension-what-if-zone-notice-lead")).toHaveTextContent(
        /^Unverified estimate\./,
      );
      expect(screen.getAllByText("Guidance, not advice.")).toHaveLength(1);
    });

    it("near the taper with no region: the general line and Set your region opens Pay details", async () => {
      const props = await pension(fakeApi(routes(nearTaperHousehold())));
      expect(
        await screen.findByText(
          "The Personal Allowance reduces when adjusted net income is above £100,000.",
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-trap-model")).toBeNull();
      await user().press(screen.getByRole("button", { name: "About Tax region" }));
      await user().press(screen.getByRole("link", { name: "Set your region" }));
      expect(props.onOpenPayDetails).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });

    it("missing pay details in the what-if opens Pay details in the app", async () => {
      const h = unansweredHousehold();
      const api = fakeApi(
        routes({
          ...h,
          profile: {
            ...h.profile,
            annualSalary: 40_000,
            employmentType: "employed",
            pensionPercent: null,
          },
        }),
      );
      const props = await pension(api);
      await screen.findByTestId("pension-hero");
      await press("pension-what-if-zone-toggle");
      await typeContribution("5");
      await user().press(screen.getByRole("link", { name: "Edit pay details" }));
      expect(props.onOpenPayDetails).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });
  });

  describe("self-employed: payments into the person's own pots", () => {
    it("the pots' payments go in, with nothing about an employer, a rate or a salary", async () => {
      const props = await pension(fakeApi(routes(selfEmployedHousehold())));
      expect(
        await screen.findByLabelText("Going in each month, £250, Payments into your pots"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Income before tax, £60,000 a year")).toBeOnTheScreen();
      expect(screen.queryByText(/employer|salary sacrifice/i)).toBeNull();
      expect(screen.queryByTestId("pension-details")).toBeNull();
      await user().press(screen.getByRole("link", { name: "Open Self Assessment" }));
      expect(props.onOpenSelfAssessment).toHaveBeenCalledTimes(1);
      await user().press(screen.getByRole("link", { name: "Edit your income" }));
      expect(props.onOpenPayDetails).toHaveBeenCalledTimes(1);
    });

    it("£200 to £400 a month in pounds: £150 less take-home, £250 more into the pension", async () => {
      const api = fakeApi(routes(selfEmployedHousehold()));
      await pension(api);
      await screen.findByTestId("pension-hero");
      await press("pension-what-if-zone-toggle");
      const sent = api.calls.length;
      expect(screen.getByTestId("pension-what-if-input").props.value).toBe("200");
      await typeContribution("400");
      // 2,400 more a year is 3,000 with the top-up. Higher rate relief gives 600 back:
      // -2,400 + 600 = -1,800 a year, -150 a month; the pension 3,000 / 12 = 250.
      expect(
        screen.getByLabelText("Change in take-home pay, minus £150 a month"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Extra into your pension, plus £250 a month")).toBeOnTheScreen();
      expect(
        screen.getByText(
          /Covered by the provider's top-up and any extra tax relief: £100 a month\./,
        ),
      ).toBeOnTheScreen();
      // The most is the £60,000 allowance a year with the top-up: 48,000 paid, 4,000 a month.
      await typeContribution("4001");
      expect(screen.getByText("Enter an amount from £0 to £4,000.")).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-what-if-result")).toBeNull();
      expect(api.calls.length).toBe(sent);
    });

    it("5000 typed a digit at a time shows nothing for the 500 it passes through", async () => {
      await pension(fakeApi(routes(selfEmployedHousehold())));
      await screen.findByTestId("pension-hero");
      await press("pension-what-if-zone-toggle");
      for (const text of ["5", "50", "500"]) {
        await typeContribution(text);
      }
      // 500 a month with the 20% top-up is 500 / 0.8 = 625.
      expect(screen.getByText(/That makes £625 a month with it\./)).toBeOnTheScreen();
      expect(screen.getByTestId("pension-what-if-result")).toBeOnTheScreen();
      await typeContribution("5000");
      expect(screen.getByText("Enter an amount from £0 to £4,000.")).toBeOnTheScreen();
      expect(screen.queryByText(/That makes/)).toBeNull();
      expect(screen.queryByTestId("pension-what-if-result")).toBeNull();
      // Closed, the zone names the saved payment, not an illustration of 500.
      await press("pension-what-if-zone-toggle");
      expect(screen.queryByText(/Your illustration/)).toBeNull();
      expect(screen.getByText(/Starting from the £200 a month/)).toBeOnTheScreen();
    });

    it("£110,000 with £500 a month: Model this contribution fills in £667", async () => {
      await pension(fakeApi(routes(selfEmployedHousehold(110_000, 500))));
      await screen.findByTestId("pension-trap-model");
      expect(screen.getByTestId("pension-trap-contribution")).toHaveTextContent(
        "In this estimate, an extra £4,000 a year into your pension brings it back to that line. That counts the provider's top-up.",
      );
      await press("pension-trap-model");
      // 4,000 with the top-up is 3,200 paid, 267 a month, on top of the 400 paid now.
      expect(screen.getByTestId("pension-what-if-input").props.value).toBe("667");
    });

    it("a change of employment type drops the typed figure: pounds are never read as a percentage", async () => {
      const { queryClient } = await pension(fakeApi(routes(selfEmployedHousehold())));
      await screen.findByTestId("pension-hero");
      await press("pension-what-if-zone-toggle");
      await typeContribution("30");
      await act(async () => {
        queryClient.setQueryData(queryKeys.userProfile(), (saved: object | undefined) => ({
          ...saved,
          employmentType: "employed",
          pensionPercent: 5,
        }));
      });
      await screen.findByTestId("pension-details");
      await press("pension-what-if-zone-toggle");
      expect(screen.getByTestId("pension-what-if-input").props.value).toBe("5");
    });

    it("no payment on a pot asks for one, and no income asks for the income", async () => {
      const props = await pension(fakeApi(routes(selfEmployedHousehold(null, 0))));
      expect(
        await screen.findByText("Enter what goes into a pot each month to see it here"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Income before tax, Not set")).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-what-if-input")).toBeNull();
      await press("pension-what-if-add-salary");
      expect(props.onOpenPayDetails).toHaveBeenCalledTimes(1);
    });
  });

  describe("details, links and order", () => {
    it("web's order: hero, strip, line, details, zone, rules, retirement line", async () => {
      await pension(fakeApi(routes(taperHousehold())));
      await screen.findByTestId("pension-hero");
      const ids = testIdsInOrder();
      const at = (id: string) => ids.indexOf(id);
      const order = [
        "pension-hero",
        "pension-figures",
        "pension-over-time",
        "pension-details",
        "pension-what-if-zone",
        "pension-trap-note",
        "pension-rules",
        "pension-retirement",
      ].map(at);
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    it("Open your retirement plan opens the app's Retirement plan page, not the website (S21)", async () => {
      const props = await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await user().press(screen.getByRole("link", { name: "Open your retirement plan" }));
      expect(props.onOpenRetirement).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalledWith(expect.stringContaining("/app/retirement"));
    });

    it("a pot row opens S8's edit form; the plus menu's Add pension pot opens the add form", async () => {
      const h = ownerPensionHousehold();
      const props = await pension(fakeApi(routes(h)));
      await screen.findByLabelText(OWNER_HERO);
      await user().press(
        screen.getByRole("link", {
          name: "Workplace pension, Nothing besides what goes in from your salary",
        }),
      );
      expect(props.onEditPot).toHaveBeenCalledWith(h.idOf("Workplace pension"));
      // No add button at the top (build spec, 10 Dec 2026): it is the plus menu's "On this page".
      expect(screen.queryByTestId("pension-add-pot")).toBeNull();
      expect(props.probe.actions().map(({ label, sameAs }) => [label, sameAs])).toEqual([
        ["Add pension pot", "addPensionPot"],
      ]);
      await props.probe.press("Add pension pot");
      expect(props.onAddPot).toHaveBeenCalledTimes(1);
    });

    it("saving the details sends the engine's body with If-Match: two places, a blank rate as not set", async () => {
      const h = taperHousehold();
      const api = fakeApi(
        routes(h, {
          "PATCH /user-profile": (body) => Object.assign({}, h.profile, body),
        }),
      );
      await pension(api);
      await screen.findByTestId("pension-hero");
      await press("pension-details-edit");
      await fireEvent.changeText(screen.getByTestId("pension-details-form-employee"), "5.555");
      await fireEvent.changeText(screen.getByTestId("pension-details-form-employer"), "");
      await press("pension-details-form-save");
      await settle();
      const patch = api.calls.find((c) => c.method === "PATCH");
      // 5.555 to two places is 5.56; the method was not touched, so it is not sent.
      expect(patch?.body).toEqual({
        annualSalary: 112_000,
        pensionPercent: 5.56,
        pensionEmployerPercent: null,
      });
      expect(patch?.ifMatch).toBeTruthy();
      expect(screen.queryByTestId("pension-details-form")).toBeNull();
      // Sent, so nothing says it is kept on the phone.
      expect(screen.queryByTestId("pension-details-kept")).toBeNull();
    });

    it("online when Flump cannot be reached (device check, 16 December 2026): the details are kept, and it says so", async () => {
      const h = taperHousehold();
      const api = fakeApi(routes(h, { "PATCH /user-profile": () => fail("server", 504) }));
      const phone = memoryOutboxDevice();
      await pension(api, { phone });
      await screen.findByTestId("pension-hero");
      await press("pension-details-edit");
      await fireEvent.changeText(screen.getByTestId("pension-details-form-employee"), "6");
      await press("pension-details-form-save");
      await settle();
      expect(api.calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
      expect(phone.saved()).toHaveLength(1);
      expect(screen.queryByTestId("pension-details-form")).toBeNull();
      expect(screen.getByTestId("pension-details-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
    });

    it("offline on a phone that keeps changes: the details form saves here and sends nothing", async () => {
      const h = taperHousehold();
      const api = fakeApi(
        routes(h, {
          "PATCH /user-profile": (body) => Object.assign({}, h.profile, body),
        }),
      );
      const phone = memoryOutboxDevice();
      const { queryClient } = await pension(api, { offline: true, phone });
      await screen.findByTestId("pension-hero");
      await press("pension-details-edit");
      expect(screen.getByTestId("pension-details-form-later")).toHaveTextContent(
        OFFLINE_EDITS.formNote,
      );
      // Nothing waits yet: no state line under the hero.
      expect(screen.queryByTestId("pension-hero-status")).toBeNull();
      await fireEvent.changeText(screen.getByTestId("pension-details-form-employee"), "6");
      await press("pension-details-form-save");
      await settle();
      expect(api.calls.some((c) => c.method === "PATCH")).toBe(false);
      // The page says its change is not sent yet, under the hero and in what is read with it.
      expect(screen.getByTestId("pension-hero-status")).toHaveTextContent(OFFLINE_EDITS.notSent);
      expect(
        screen.getByLabelText(new RegExp(`^Total in your pots, .*, ${OFFLINE_EDITS.notSent}$`)),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-details-form")).toBeNull();
      expect(screen.getByTestId("pension-details-kept")).toHaveTextContent(OFFLINE_EDITS.kept);
      // The kept change carries the typed 6% and the version it was made against.
      expect(phone.saved()).toEqual([
        expect.objectContaining({
          kind: "profile.update",
          target: "profile",
          body: expect.objectContaining({ pensionPercent: 6 }),
          version: h.profile.updatedAt,
        }),
      ]);
      expect(queryClient.getQueryData(queryKeys.userProfile())).toMatchObject({
        pensionPercent: 6,
      });
    });
  });

  describe("states", () => {
    it("nothing saved: web's empty state with Add pension pot, no strip or zone", async () => {
      const props = await pension(fakeApi(routes(emptyPensionHousehold())));
      expect(await screen.findByText("No pension pots yet")).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-figures")).toBeNull();
      expect(screen.queryByTestId("pension-what-if-zone")).toBeNull();
      await press("pension-empty-add");
      expect(props.onAddPot).toHaveBeenCalledTimes(1);
    });

    it("loading: nothing for 200ms, then the skeleton, then the figures in place", async () => {
      let release: (() => void) | undefined;
      const h = ownerPensionHousehold();
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await pension(
        fakeApi(
          routes(h, {
            "GET /accounts": async () => {
              await gate;
              return h.accounts;
            },
          }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(150));
      expect(screen.queryByTestId("pension-hero-loading")).toBeNull();
      await act(async () => jest.advanceTimersByTimeAsync(100));
      expect(screen.getByTestId("pension-hero-loading")).toBeOnTheScreen();
      await act(async () => {
        release?.();
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
    });

    it("a failed read: the error with Try again, never the empty state", async () => {
      const h = ownerPensionHousehold();
      await pension(
        fakeApi(
          routes(h, { "GET /accounts": () => fail("unavailable", 503, "service_unavailable") }),
        ),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("pension-error")).toBeOnTheScreen();
      expect(screen.getByTestId("pension-retry")).toBeOnTheScreen();
      expect(screen.queryByText("No pension pots yet")).toBeNull();
    });

    it("terms not agreed: the terms screen", async () => {
      await pension(
        fakeApi(
          routes(ownerPensionHousehold(), {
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

    it("out of step: a pension value this version cannot read is an error, not the connection", async () => {
      const h = ownerPensionHousehold();
      await pension(
        fakeApi(routes(h, { "GET /user-profile": () => ({ ...h.profile, pensionPercent: "8" }) })),
      );
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId("pension-error")).toBeOnTheScreen();
      expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    });

    it("offline: the saved figures with no add, edit or details form; the what-if stays", async () => {
      const { probe } = await pension(fakeApi(routes(ownerPensionHousehold())), {
        offline: true,
      });
      expect(await screen.findByLabelText(OWNER_HERO)).toBeOnTheScreen();
      expect(screen.queryByTestId("pension-add-pot")).toBeNull();
      expect(probe.actions()).toEqual([]);
      expect(screen.queryAllByRole("link", { name: /Workplace pension/ })).toHaveLength(0);
      expect(screen.queryByTestId("pension-details-edit")).toBeNull();
      expect(screen.getByTestId("pension-what-if-zone-toggle")).toBeOnTheScreen();
    });

    it.each([
      ["light", light],
      ["dark", dark],
    ] as const)("draws in semantic colours only in %s", async (scheme, palette) => {
      await pension(fakeApi(routes(taperHousehold())), { scheme });
      await screen.findByTestId("pension-hero");
      const text = treeText();
      expect(text).toContain(palette.colors["text.primary"]);
      expect(text).not.toContain(palette.colors["status.danger.text"]);
    });
  });

  describe("on a tablet (tablet plan, piece 3)", () => {
    it("runs wide from 840: web's 1,200 column, the 720 column under it", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      // 839: the 720 column in the middle, (839 - 720) / 2 rounded up = 60 either side.
      await layOutScreen("pension", 839);
      expect(pageContentSide()).toBe(60);
      // 840: wide, the 40 gutter; 1376: (1376 - 1200) / 2 = 88 either side.
      await layOutScreen("pension", 840);
      expect(pageContentSide()).toBe(40);
      await layOutScreen("pension", 1376);
      expect(pageContentSide()).toBe(88);
    });

    it("keeps a typed contribution and its outcome as the tablet turns across 840, split from 840", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await layOutScreen("pension", 1024);
      await press("pension-what-if-zone-toggle");
      const input = screen.getByTestId("pension-what-if-input");
      await typeContribution("10");
      for (const width of [839, 840]) {
        await layOutScreen("pension", width);
        // Web's PensionContributionScenario: the input beside the outcome from 840 only.
        expect(styleOf("pension-what-if").flexDirection).toBe(width < 840 ? undefined : "row");
        expect(screen.getByTestId("pension-what-if-input")).toBe(input);
        expect(input).toHaveDisplayValue("10");
        expect(
          screen.getByLabelText("Change in take-home pay, minus £58 a month"),
        ).toBeOnTheScreen();
      }
    });

    it("the details form's fields sit three across from 840, as web's editGrid, keeping what was typed", async () => {
      await pension(fakeApi(routes(ownerPensionHousehold())));
      await screen.findByLabelText(OWNER_HERO);
      await press("pension-details-edit");
      const salary = screen.getByTestId("pension-details-form-salary");
      await fireEvent.changeText(salary, "41000");
      for (const width of [839, 840]) {
        await layOutScreen("pension", width);
        expect(styleOf("pension-details-form-fields").flexWrap).toBe(
          width < 840 ? undefined : "wrap",
        );
        expect(styleOf("pension-details-form-salary-cell").width).toBe(
          width < 840 ? undefined : `${100 / 3}%`,
        );
        expect(screen.getByTestId("pension-details-form-salary")).toBe(salary);
        expect(salary).toHaveDisplayValue("41000");
      }
    });
  });
});

describe("Pension's 'Not sent yet' follows only what the page reads (device re-check, 16 December 2026)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each([
    ["the employer's rate", { pensionEmployerPercent: 4 }, true],
    // The contributions and the take-home what-if are worked out from the salary.
    ["the salary", { annualSalary: 90_000 }, true],
    // The take-home what-if reads a typed take-home (`takeHomeFacts`).
    ["the typed take-home", { monthlyTakeHome: 3000 }, true],
    // Read by Retirement, never by Pension.
    ["the year of birth", { birthYear: 1980 }, false],
    ["the housing cost", { monthlyHousingCost: 900 }, false],
    ["the first name", { firstName: "Ann" }, false],
  ])("a change kept to %s %j (marked: %s)", async (_name, body, marked) => {
    const phone = memoryOutboxDevice([keptProfileEdit(body)]);
    await pension(fakeApi(routes(taperHousehold())), { offline: true, phone });
    await screen.findByTestId("pension-hero");
    await settle();
    if (marked) {
      expect(screen.getByTestId("pension-hero-status")).toHaveTextContent(OFFLINE_EDITS.notSent);
    } else {
      expect(screen.queryByTestId("pension-hero-status")).toBeNull();
    }
  });
});
