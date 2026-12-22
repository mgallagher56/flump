import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { dark, light, textStyles } from "@flump/tokens/native";
import { render, screen } from "@testing-library/react-native";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { formatWholePounds, Money, spokenPounds } from "./Money";
import { moneyStates } from "./Money.states";

const styleOf = (testID: string) => textStyle(screen.getByTestId(testID).props.style);

/** A £1,800 owed figure with Hide amounts on or off. */
const owedFigure = (hidden: boolean) => (
  <ThemeProvider scheme="light">
    <HideAmountsContext.Provider value={{ hidden }}>
      <Money value={-1800} testID="owed" />
    </HideAmountsContext.Provider>
  </ThemeProvider>
);

describe("Money", () => {
  it("shows whole pounds, rounding pence to the nearest pound", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={1204.5} testID="m" />
        <Money value={12.34} testID="default-frac" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("m")).toHaveTextContent("£1,205");
    expect(screen.getByTestId("default-frac")).toHaveTextContent("£12");
  });

  it("rounds negative halves away from zero to match web's Money and useFormatCurrency", async () => {
    // Matches packages/ui/src/primitives/Money/Money.tsx (normalise / formatMoney) and
    // apps/web/app/hooks/useFormatCurrency.ts (Intl.NumberFormat en-GB halfExpand).
    // Hand-worked:
    //   |-1204.5| = 1204.5 -> rounds half away from zero to 1205 -> "-£1,205"
    //   |-0.5|    = 0.5    -> rounds half away from zero to 1    -> "-£1"
    //   |-0.4|    = 0.4    -> rounds to 0, sign omitted           -> "£0" (never "-£0")
    await render(
      <ThemeProvider scheme="light">
        <Money value={-1204.5} testID="neg-half" />
        <Money value={-0.5} testID="neg-sub-pound" />
        <Money value={-0.4} testID="neg-zero" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("neg-half")).toHaveTextContent("-£1,205");
    expect(screen.getByTestId("neg-sub-pound")).toHaveTextContent("-£1");
    expect(screen.getByTestId("neg-zero")).toHaveTextContent("£0");
    expect(formatWholePounds(-1204.5)).toBe("-£1,205");
    expect(spokenPounds(-1204.5)).toBe("minus £1,205");
  });

  it("shows pence when fractionDigits is 2", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={12.34} fractionDigits={2} testID="pence" />
        <Money value={12.5} fractionDigits={2} testID="half" />
        <Money value={12} fractionDigits={2} testID="whole" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("pence")).toHaveTextContent("£12.34");
    expect(screen.getByTestId("half")).toHaveTextContent("£12.50");
    expect(screen.getByTestId("whole")).toHaveTextContent("£12.00");
  });

  it("shows Not set for null, never £0", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={null} testID="m" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("m")).toHaveTextContent("Not set");
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("shows £0 for a real zero", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={0} testID="m" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("m")).toHaveTextContent("£0");
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("a debt is in the primary text colour, not red, in %s", async (scheme, tokens) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <Money value={-23_500} testID="m" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("m")).toHaveTextContent("-£23,500");
    expect(styleOf("m").color).toBe(tokens.colors["text.primary"]);
    expect(styleOf("m").color).not.toBe(tokens.colors["status.danger.text"]);
  });

  it("always uses tabular numerals", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={87} size="sm" color="secondary" testID="m" />
      </ThemeProvider>,
    );
    expect(styleOf("m").fontVariant).toEqual(["tabular-nums"]);
    expect(styleOf("m").color).toBe(light.colors["text.secondary"]);
  });

  it.each([
    ["sm", "body.sm"],
    ["md", "body.md"],
    ["lg", "heading.lg"],
  ] as const)("size %s uses the %s text style", async (size, key) => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={10} size={size} testID="m" />
      </ThemeProvider>,
    );
    expect(styleOf("m").fontSize).toBe(textStyles[key].fontSize);
  });

  it("size kpi is web's phone KPI value: numeric.kpi stepped to 24 on a 28.8 line; hero is numeric.hero's 36", async () => {
    // KpiCard.styles: numeric.kpi (32, 600, 1.2, -0.02em) at fontSizes.2xl on a phone, so 24,
    // 24 x 1.2 = 28.8, 24 x -0.02 = -0.48. numeric.hero on a phone: 36, 700, 43.2.
    await render(
      <ThemeProvider scheme="light">
        <Money value={10} size="kpi" testID="m" />
        <Money value={10} size="hero" testID="h" />
      </ThemeProvider>,
    );
    expect(styleOf("m")).toMatchObject({
      fontSize: 24,
      lineHeight: 28.8,
      letterSpacing: -0.48,
      fontWeight: "600",
    });
    expect(styleOf("h")).toMatchObject({ fontSize: 36, lineHeight: 43.2, fontWeight: "700" });
  });

  it.each(Object.entries(moneyStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<Money {...props} />);
  });
  it("a figure is one line that shrinks rather than breaks mid-number, never below numeric.sm", async () => {
    // Device check (M1 step 5, iOS at the largest text size): "£641,70 / 0" on the Home hero.
    await render(
      <ThemeProvider scheme="light">
        <Money value={641_700} size="lg" testID="lg" />
        <Money value={641_700} size="sm" testID="sm" />
      </ThemeProvider>,
    );
    const lg = screen.getByTestId("lg").props;
    expect(lg.numberOfLines).toBe(1);
    expect(lg.adjustsFontSizeToFit).toBe(true);
    // numeric.sm (14) over heading.lg (22).
    expect(lg.minimumFontScale).toBeCloseTo(14 / 22, 6);
    expect(lg.maxFontSizeMultiplier).toBeUndefined();
    // Already at the floor: it never shrinks.
    expect(screen.getByTestId("sm").props.minimumFontScale).toBe(1);
  });

  it("hidden (E12 S18): one fixed mask whatever the figure, tabular, read as Hidden", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HideAmountsContext.Provider value={{ hidden: true }}>
          <Money value={641_700} size="hero" testID="big" />
          <Money value={-12} signed testID="small" />
          <Money value={12.34} fractionDigits={2} testID="pence" />
        </HideAmountsContext.Provider>
      </ThemeProvider>,
    );
    for (const id of ["big", "small", "pence"]) {
      expect(screen.getByTestId(id)).toHaveTextContent(HIDE_AMOUNTS.mask);
      expect(screen.getByTestId(id).props.accessibilityLabel).toBe(HIDE_AMOUNTS.spoken);
    }
    expect(HIDE_AMOUNTS.mask).not.toMatch(/\d/);
    expect(styleOf("big").fontVariant).toEqual(["tabular-nums"]);
  });

  it("shown again after hiding, it is labelled with its figure, not left reading Hidden", async () => {
    await render(owedFigure(true));
    expect(screen.getByTestId("owed").props.accessibilityLabel).toBe(HIDE_AMOUNTS.spoken);
    await screen.rerender(owedFigure(false));
    expect(screen.getByTestId("owed")).toHaveTextContent("-£1,800");
    expect(screen.getByTestId("owed").props.accessibilityLabel).toBe("-£1,800");
  });

  it("hidden: an unknown figure still says Not set, which gives no amount away", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HideAmountsContext.Provider value={{ hidden: true }}>
          <Money value={null} testID="unknown" />
        </HideAmountsContext.Provider>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("unknown")).toHaveTextContent("Not set");
  });

  it("reads hiding from a plain context: Money imports no store, session or provider", () => {
    const source = readFileSync(join(__dirname, "Money.tsx"), "utf8");
    for (const spec of ["auth/", "expo-secure-store", "HideAmountsProvider", "storageKeys"]) {
      expect([spec, source.includes(spec)]).toEqual([spec, false]);
    }
  });
});
