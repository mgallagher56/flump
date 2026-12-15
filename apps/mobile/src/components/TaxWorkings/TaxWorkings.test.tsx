import { render, screen, userEvent, within } from "@testing-library/react-native";
import { IDS } from "../../features/tax/selfAssessmentTestData";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { PageLayoutContext } from "../../theme/pageColumn";
import type { PageLayout } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TaxWorkings } from "./TaxWorkings";
import type { TaxWorkingsProps } from "./TaxWorkings";
import { taxWorkingsStates, taxWorkingsWideStates } from "./TaxWorkings.states";

const draw = (props: TaxWorkingsProps) =>
  render(
    <ThemeProvider scheme="light">
      <TaxWorkings {...props} />
    </ThemeProvider>,
  );

/** Each line of the workings as a screen reader reads it. */
const rows = () =>
  screen
    .getAllByTestId(/^tax-workings-rows-row-/)
    .map((row) => String(row.props.accessibilityLabel));

/** A wide page 944 across (1024 less the 40 gutters), as `Screen` gives from 840. */
const WIDE: PageLayout = { wide: true, contentWidth: 944, columns: 2 };
const drawWide = (props: TaxWorkingsProps) =>
  render(
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider value={WIDE}>
        <TaxWorkings {...props} />
      </PageLayoutContext.Provider>
    </ThemeProvider>,
  );
const style = (id: string) => viewStyle(screen.getByTestId(id).props.style);

describe("TaxWorkings", () => {
  it("web's workings for £24,000 of trading income, figures worked by hand", async () => {
    await draw(taxWorkingsStates.trading);
    expect(screen.getByRole("header", { name: "Workings for 2026/27" })).toBeOnTheScreen();
    // By hand, 2026/27 England: £24,000 less the £1,000 trading allowance is £23,000 profit.
    // Taxable £23,000 - £12,570 = £10,430 at 20% = £2,086. Class 4: £10,430 at 6% = £625.80.
    // Bill £2,086 + £625.80 = £2,711.80, £2,712 to the pound. A self-employed person's salary
    // is not PAYE pay, so the salary line is Not set.
    expect(rows()).toEqual([
      "Salary through PAYE, Not set",
      "Self-employed profit, £23,000",
      "Your share of rental profit, before mortgage interest, £0",
      "Savings interest and dividends, £0",
      "Total income, £23,000",
      "Personal Allowance, £12,570",
      "Taxable income, £10,430",
      "Income Tax on self-employed profit, £2,086",
      "National Insurance on self-employed profit (Class 4), £626",
      "Tax on rental profit, £0",
      "Tax credit for mortgage interest (Section 24), £0",
      "Estimated tax bill, £2,712",
    ]);
  });

  it("shares differ: web's pinned rows, the credit read as minus, and Flat B's share from Accounts", async () => {
    await draw(taxWorkingsStates.sharesDiffer);
    // Web's characterisation values: rent counted in full £18,000 plus Flat B's 25% of £12,000
    // (£3,000) = £21,000; £60,000 + £21,000 = £81,000; less £12,570 = £68,430. Rent taxed at 40%
    // = £8,400; the credit is 20% of £10,800 interest = £2,160; bill £8,400 - £2,160 = £6,240.
    expect(rows()).toEqual([
      "Salary through PAYE, £60,000",
      "Self-employed profit, £0",
      "Your share of rental profit, before mortgage interest, £21,000",
      "Savings interest and dividends, £0",
      "Total income, £81,000",
      "Personal Allowance, £12,570",
      "Taxable income, £68,430",
      "Income Tax on self-employed profit, £0",
      "National Insurance on self-employed profit (Class 4), £0",
      "Tax on rental profit, £8,400",
      "Tax credit for mortgage interest (Section 24), minus £2,160",
      "Estimated tax bill, £6,240",
    ]);
    expect(screen.getByText("-£2,160")).toBeOnTheScreen();
    expect(screen.getByTestId(`tax-workings-note-share-${IDS.flatB}`)).toHaveTextContent(
      "Flat B. Your share: 25%, from Accounts",
    );
  });

  it("shows the saved salary, never a typed one, with the way to the Pay tab's details", async () => {
    const onEditSalary = jest.fn();
    await draw({ ...taxWorkingsStates.sharesDiffer, onEditSalary });
    expect(screen.getByTestId("tax-workings-salary")).toHaveTextContent(
      "The salary your employer pays through PAYE: £60,000 a year before tax. The estimate reads it from your pay details.",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent
      .setup()
      .press(screen.getByRole("link", { name: "Edit pay details on the Pay tab" }));
    expect(onEditSalary).toHaveBeenCalledTimes(1);
  });

  it("an unknown estimate shows only the saved salary, no workings from a stand-in £0", async () => {
    await draw(taxWorkingsStates.unknown);
    expect(screen.queryByRole("header", { name: "Workings for 2026/27" })).toBeNull();
    expect(screen.getByTestId("tax-workings-salary")).toHaveTextContent(
      "The salary your employer pays through PAYE: not saved. The estimate reads it from your pay details.",
    );
    expect(screen.queryByText("£0")).toBeNull();
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("puts Your figures in two fifths beside the workings in three, 20 apart, as web's", async () => {
      await drawWide(taxWorkingsStates.trading);
      expect(style("tax-workings")).toMatchObject({
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 20,
      });
      expect(style("tax-workings-figures")).toMatchObject({ flexGrow: 2, flexBasis: 0 });
      expect(style("tax-workings-lines")).toMatchObject({ flexGrow: 3, flexBasis: 0 });
      expect(
        within(screen.getByTestId("tax-workings-lines")).getByRole("header", {
          name: "Workings for 2026/27",
        }),
      ).toBeOnTheScreen();
    });

    it.each(Object.entries(taxWorkingsWideStates))(
      "the gallery's %s sits in two fifths and three at 1024",
      async (_name, props) => {
        await drawWide(props);
        expect(style("tax-workings-figures")).toMatchObject({ flexGrow: 2, flexBasis: 0 });
        expect(style("tax-workings-lines")).toMatchObject({ flexGrow: 3, flexBasis: 0 });
      },
    );

    it("with no workings the figures keep their two fifths, as web's grid", async () => {
      await drawWide(taxWorkingsStates.unknown);
      expect(style("tax-workings-figures")).toMatchObject({ flexGrow: 2 });
      expect(style("tax-workings-lines")).toMatchObject({ flexGrow: 3 });
      expect(screen.getByTestId("tax-workings-lines").children).toHaveLength(0);
    });

    it("on a phone the cards stack 16 apart with nothing in place of missing workings", async () => {
      await draw(taxWorkingsStates.trading);
      expect(style("tax-workings")).toEqual({ gap: 16 });
      expect(screen.getByTestId("tax-workings-figures").props.style).toBeUndefined();
      await draw(taxWorkingsStates.unknown);
      expect(screen.queryByTestId("tax-workings-lines")).toBeNull();
    });
  });

  it.each(Object.entries(taxWorkingsStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<TaxWorkings {...props} />);
  });
});
