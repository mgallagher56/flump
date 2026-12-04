import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Linking } from "react-native";
import { TOOL_ITEMS } from "../../navigation/toolItems";
import type { ToolSlug } from "../../navigation/toolItems";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { Calculator } from "./Calculator";

/** The clock web's characterisation run uses (calculators.characterisation.test.tsx). */
const NOW = new Date("2026-12-04T12:00:00Z");

const GUIDE = (slug: string) => ({ url: `https://app.test.invalid/tools/${slug}`, exact: true });

const DEBT = "uk-debt-snowball-vs-avalanche-calculator";
const ZERO = "0-percent-balance-transfer-payoff-calculator";
const OVERDRAFT = "overdraft-cost-and-payoff-calculator";
const MORTGAGE = "mortgage-overpayment-vs-isa-calculator";
const BUILT: ReadonlyArray<ToolSlug> = [DEBT, ZERO, OVERDRAFT, MORTGAGE];

async function show(
  slug: ToolSlug,
  { scheme = "light", exact = true }: { scheme?: "light" | "dark"; exact?: boolean } = {},
) {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  await render(
    <ThemeProvider scheme={scheme}>
      <Calculator
        slug={slug}
        guide={exact ? GUIDE(slug) : { url: "https://site.test.invalid", exact: false }}
      />
    </ThemeProvider>,
  );
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

/** Replaces a field's text, as a person clearing it and typing. */
async function retype(testID: string, text: string) {
  const u = user();
  await u.clear(screen.getByTestId(testID));
  if (text) {
    await u.type(screen.getByTestId(testID), text);
  }
}

const headline = () => screen.getByTestId("tool-outcome-headline");
const figureIn = (testID: string) => within(screen.getByTestId(testID)).getAllByText(/./)[1];

/** The rendered tree as text, with the theme object (which refers back to itself) cut. */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "_owner") {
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

describe("Calculator", () => {
  let fetchSpy: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    fetchSpy = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("overdraft", () => {
    it("web's example: £1,200 at 39.9% EAR", async () => {
      await show(OVERDRAFT);
      // By hand: 1,200 x 39.9% = £478.80 a year, shown £479; 478.80 / 12 = £39.90, shown £40.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£479");
      expect(screen.getByText("£40 a month, charged to your current account.")).toBeOnTheScreen();
    });

    it("a typed balance changes the result", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "1000");
      // By hand: 1,000 x 39.9% = £399 a year; 399 / 12 = £33.25, shown £33.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£399");
      expect(screen.getByText("£33 a month, charged to your current account.")).toBeOnTheScreen();
    });

    it("a balance over £25,000 is held at £25,000", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "30000");
      expect(screen.getByTestId("tool-inputs-balance")).toHaveDisplayValue("25,000");
      // By hand: 25,000 x 39.9% = £9,975 a year.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£9,975");
    });

    it("a blank balance reads as nothing owed: £0, never a refusal", async () => {
      await show(OVERDRAFT);
      await retype("tool-inputs-balance", "");
      expect(screen.getByTestId("tool-inputs-balance")).toHaveDisplayValue("");
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£0");
    });
  });

  describe("0% balance transfer", () => {
    it("web's example: £3,600, 18 months, 24.9% after", async () => {
      await show(ZERO);
      // By hand: 3,600 / 18 = £200 a month. Minimum: 2% of 3,600 = £72 (over £25), x 18 = £1,296
      // paid, leaving 3,600 - 1,296 = £2,304. First-year interest: 2,304 x 24.9% = £573.70, £574.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£200");
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£2,304");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£574");
    });

    it("when the minimum alone clears it, the interest card goes", async () => {
      await show(ZERO);
      await retype("tool-inputs-balance", "100");
      // By hand: the minimum is £25 (2% of 100 is £2), x 18 = £450, more than the £100 owed.
      expect(screen.getByText("Minimum payments clear it in time.")).toBeOnTheScreen();
      expect(screen.queryByTestId("tool-outcome-supporting-1")).toBeNull();
      // 100 / 18 = £5.56, shown £6.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£6");
    });

    it("no balance: the engine's words in place of a payment", async () => {
      await show(ZERO);
      await retype("tool-inputs-balance", "0");
      expect(within(headline()).getByText("No balance to repay")).toBeOnTheScreen();
      expect(screen.getByText("Nothing is left when the deal ends.")).toBeOnTheScreen();
    });

    it("months over 48 are held at 48", async () => {
      await show(ZERO);
      await retype("tool-inputs-months", "60");
      expect(screen.getByTestId("tool-inputs-months")).toHaveDisplayValue("48");
      // By hand: 3,600 / 48 = £75 a month.
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£75");
    });
  });

  describe("debt payoff methods", () => {
    it("web's example gives web's figures (calculators.characterisation.json)", async () => {
      await show(DEBT);
      expect(within(headline()).getByText("August 2029")).toBeOnTheScreen();
      expect(
        screen.getByText("With the highest rate first. Smallest balance first: September 2029."),
      ).toBeOnTheScreen();
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£1,864");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£2,131");
    });

    it("Show details lists both methods with their time to pay off", async () => {
      await show(DEBT);
      expect(screen.queryByTestId("debt-methods-table")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Show details" }));
      expect(
        screen.getByLabelText(
          "Highest rate first, Total interest £1,864, Debt-free date August 2029, Time to pay off: 2 years 8 months",
        ),
      ).toBeOnTheScreen();
      expect(
        screen.getByLabelText(
          "Smallest balance first, Total interest £2,131, Debt-free date September 2029, Time to pay off: 2 years 9 months",
        ),
      ).toBeOnTheScreen();
    });

    it("no balances: nothing owed, no interest and no details drawer", async () => {
      await show(DEBT);
      await retype("debt-rows-d1-balance", "");
      await retype("debt-rows-d2-balance", "");
      expect(within(headline()).getByText("No balance to repay")).toBeOnTheScreen();
      expect(screen.getAllByText("No interest, as there is no balance.")).toHaveLength(2);
      expect(screen.queryByRole("button", { name: "Show details" })).toBeNull();
    });

    it("minimums of £0 and no extra: not paid off, with no figure", async () => {
      await show(DEBT);
      for (const id of ["d1", "d2"]) {
        await user().press(screen.getByTestId(`debt-rows-${id}-edit`));
        await retype(`debt-rows-${id}-minimum`, "0");
      }
      await retype("tool-inputs-extra", "0");
      expect(within(headline()).getByText("Not paid off at these payments")).toBeOnTheScreen();
      expect(within(screen.getByTestId("tool-outcome")).queryByText(/£/)).toBeNull();
    });
  });

  describe("mortgage overpayment or ISA", () => {
    it("web's example gives web's figures (calculators.characterisation.json)", async () => {
      await show(MORTGAGE);
      expect(figureIn("tool-outcome-headline")).toHaveTextContent("£63,039");
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£36,349");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£99,388");
      await user().press(screen.getByRole("button", { name: "How this is worked out" }));
      expect(
        screen.getByText(/^Overpaying pays the mortgage off 5 years 4 months sooner/),
      ).toBeOnTheScreen();
    });

    it("no extra a month: nothing saved and nothing grown, said under the saving", async () => {
      await show(MORTGAGE);
      await retype("tool-inputs-extra", "0");
      // By hand: with no extra money a month, nothing is overpaid and nothing paid into the ISA.
      expect(figureIn("tool-outcome-supporting-0")).toHaveTextContent("£0");
      expect(figureIn("tool-outcome-supporting-1")).toHaveTextContent("£0");
      expect(screen.getByText("No overpayment entered.")).toBeOnTheScreen();
    });

    it("the term and ISA growth sit behind their drawer; the term is held at 40 years", async () => {
      await show(MORTGAGE);
      expect(screen.queryByTestId("mortgage-isa-more-inputs-termYears")).toBeNull();
      await user().press(screen.getByRole("button", { name: "Mortgage term and ISA growth" }));
      await retype("mortgage-isa-more-inputs-termYears", "55");
      expect(screen.getByTestId("mortgage-isa-more-inputs-termYears")).toHaveDisplayValue("40");
    });
  });

  it.each(BUILT)("%s shows at most three figures in its first view", async (slug) => {
    await show(slug);
    // One headline and at most two supporting figures (#703), each a value under its label.
    const values = screen.queryAllByTestId(/^tool-outcome-(headline|supporting-\d)-(figure|text)$/);
    expect(values.length).toBeGreaterThan(0);
    expect(values.length).toBeLessThanOrEqual(3);
    // Every drawer starts closed: none of their words show.
    expect(
      screen.queryByText(/^Both methods pay|^An arranged overdraft|^Any balance left/),
    ).toBeNull();
  });

  it.each(BUILT)("%s sends no request while typed into", async (slug) => {
    await show(slug);
    const fields = screen.getAllByTestId(/^(tool-inputs|debt-rows)-.*(balance|extra)$/);
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) {
      await user().type(field, "5");
    }
    jest.advanceTimersByTime(2000);
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it.each(BUILT)("%s has the one projection notice, in no warning colour", async (slug) => {
    await show(slug);
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("no danger or warning colour on any tool in %s", async (scheme, set) => {
    for (const slug of BUILT) {
      await show(slug, { scheme });
      const json = treeText();
      for (const token of [
        "status.danger.text",
        "status.danger.solid",
        "status.danger.bg",
        "status.warning.text",
        "status.warning.solid",
        "status.warning.bg",
      ] as const) {
        expect([slug, token, json.includes(JSON.stringify(set.colors[token]))]).toEqual([
          slug,
          token,
          false,
        ]);
      }
    }
  });

  it("each page has the tool's line once and links its guide on the website", async () => {
    for (const tool of TOOL_ITEMS) {
      await show(tool.slug);
      expect(screen.getAllByText(tool.description)).toHaveLength(1);
      await user().press(
        screen.getByRole("link", { name: "Guide and common questions on the website" }),
      );
      expect(Linking.openURL).toHaveBeenLastCalledWith(
        `https://app.test.invalid/tools/${tool.slug}`,
      );
    }
  });

  it("the four tools PR C and D build show only the line and the guide link for now", async () => {
    await show("uk-pay-rise-take-home-calculator");
    expect(screen.queryByTestId("tool-outcome")).toBeNull();
    expect(screen.queryByTestId("projection-notice")).toBeNull();
  });

  it("without the web app's address the link says where it really goes", async () => {
    await show(OVERDRAFT, { exact: false });
    await user().press(
      screen.getByRole("link", {
        name: "Open the Flump website. Guide and common questions on the website.",
      }),
    );
    expect(Linking.openURL).toHaveBeenCalledWith("https://site.test.invalid");
  });
});
