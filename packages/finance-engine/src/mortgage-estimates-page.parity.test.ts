// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  mortgageEstimatesHousingRoom,
  selectMortgageEstimatesFromRows,
  selectMortgageEstimatesSaved,
} from "./mortgage-estimates-page.js";
import { PERSONAS } from "./picture/__fixtures__/index.js";
import type { PersonaFixture } from "./picture/__fixtures__/types.js";
import type { BudgetRowLike } from "./picture/budget-rows.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import type { ProfileFacts } from "./picture/input.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import type { UserProfileData } from "./profile.js";
import { SAMPLE_HOUSEHOLDS } from "./sample-households.js";

/**
 * Phone equals web (E12 S22): the mobile app's one call from the four reads gives the same saved
 * half as web's page, which builds its figures through `buildWorkspacePicture` (apps/web
 * `utils/financialPicture.ts`: `buildFinancialPicture(financialPictureInputFromRows(rows))`, the
 * two calls repeated here, as web cannot be imported from the engine).
 */

interface Rows {
  profile: Partial<UserProfileData> | null;
  accounts: Array<RawAccount>;
  details: Array<RawAccountDetail>;
  budgetEntries: Array<BudgetRowLike>;
}

afterEach(() => {
  vi.useRealTimers();
});

const SWITCHES = [
  { includeSavings: false, includeOtherSpending: false },
  { includeSavings: true, includeOtherSpending: false },
  { includeSavings: false, includeOtherSpending: true },
  { includeSavings: true, includeOtherSpending: true },
];

function expectSameSavedHalf(rows: Rows, today: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(today));
  const picture = buildFinancialPicture(
    financialPictureInputFromRows({
      profile: rows.profile,
      accounts: rows.accounts,
      accountDetails: rows.details,
      budgetEntries: rows.budgetEntries,
      taxRecords: [],
    }),
  );
  const web = selectMortgageEstimatesSaved({
    figures: picture,
    accounts: rows.accounts,
    profile: rows.profile,
  });
  const phone = selectMortgageEstimatesFromRows({
    accounts: rows.accounts,
    details: rows.details,
    budgetEntries: rows.budgetEntries,
    profile: rows.profile,
    today: new Date(today),
  });
  expect(phone.figures.takeHome).toEqual(picture.takeHome);
  expect(phone.figures.budgetRows).toEqual(picture.budgetRows);
  expect(phone.figures.safeToSpend).toEqual(picture.safeToSpend);
  expect(phone.figures.housingPayment).toEqual(picture.housingPayment);
  expect(phone.figures.housingRoom).toEqual(picture.housingRoom);
  for (const switches of SWITCHES) {
    expect(mortgageEstimatesHousingRoom(phone.figures, switches)).toEqual(
      mortgageEstimatesHousingRoom(picture, switches),
    );
  }
  expect(phone.residentialMortgage).toEqual(web.residentialMortgage);
  expect(phone.salaryGbp).toBe(web.salaryGbp);
  expect(phone.mortgageBalanceGbp).toBe(web.mortgageBalanceGbp);
  expect(phone.mortgageRatePct).toBe(web.mortgageRatePct);
  expect(phone.mortgageTermYears).toBe(web.mortgageTermYears);
  return phone;
}

/** A fixture's facts as a stored profile, unanswered facts left out (both read them as unset). */
function storedProfileFrom(facts: ProfileFacts): Partial<UserProfileData> {
  const stored: Partial<UserProfileData> = {};
  for (const [key, value] of Object.entries(facts)) {
    if (value !== null) {
      Object.assign(stored, { [key]: value });
    }
  }
  return stored;
}

const rowsFrom = (fixture: PersonaFixture): Rows => ({
  profile: storedProfileFrom(fixture.profile),
  accounts: fixture.accounts,
  details: fixture.details,
  budgetEntries: fixture.budget,
});

describe("phone equals web: every sample household", () => {
  it.each(Object.entries(SAMPLE_HOUSEHOLDS))("%s", (_key, household) => {
    const phone = expectSameSavedHalf(rowsFrom(household.fixture), "2026-12-05T12:00:00Z");
    // Each sample household has salary and essentials, so the figure is known on both paths.
    expect(phone.figures.housingRoom.status).toBe("known");
  });

  it("the renter starts from no saved mortgage and the 25-year default", () => {
    const phone = expectSameSavedHalf(
      rowsFrom(SAMPLE_HOUSEHOLDS.renter.fixture),
      "2026-12-05T12:00:00Z",
    );
    expect(phone.residentialMortgage).toBeNull();
    expect(phone.mortgageBalanceGbp).toBeNull();
    // No saved term: 300 months / 12 = 25 years.
    expect(phone.mortgageTermYears).toBe(25);
  });

  it("the home owner starts from the saved mortgage", () => {
    const phone = expectSameSavedHalf(
      rowsFrom(SAMPLE_HOUSEHOLDS.homeowner.fixture),
      "2026-12-05T12:00:00Z",
    );
    expect(phone.residentialMortgage?.type).toBe("Mortgage");
    expect(phone.mortgageBalanceGbp).toBeGreaterThan(0);
  });
});

describe("phone equals web: the engine's persona fixtures", () => {
  it.each(Object.entries(PERSONAS))("%s", (_name, { fixture }) => {
    expectSameSavedHalf(rowsFrom(fixture), "2026-12-05T12:00:00Z");
  });
});

describe("phone equals web: edges", () => {
  it("no rows at all: unknown figures on both paths", () => {
    const phone = expectSameSavedHalf(
      { profile: null, accounts: [], details: [], budgetEntries: [] },
      "2026-12-05T12:00:00Z",
    );
    expect(phone.figures.housingRoom.status).not.toBe("known");
    expect(phone.salaryGbp).toBeNull();
  });

  it("a buy to let mortgage listed first is passed over, and string fields are read", () => {
    const phone = expectSameSavedHalf(
      {
        profile: { annualSalary: 45_000, employmentType: "employed", taxRegion: "ENGLAND" },
        accounts: [
          {
            id: "btl",
            type: "Mortgage",
            propertyCategory: "buy_to_let",
            balance: 150_000,
            interestRate: 5.5,
          },
          {
            id: "home",
            type: "Mortgage",
            balance: "180000",
            interestRate: "4.25",
            remainingTermMonths: 235,
          },
        ],
        details: [],
        budgetEntries: [
          { id: "b1", name: "Groceries", category: "expenses", amount: 500, isEssential: true },
        ],
      },
      "2026-12-05T12:00:00Z",
    );
    expect(phone.residentialMortgage?.id).toBe("home");
    expect(phone.mortgageBalanceGbp).toBe(180_000);
    expect(phone.mortgageRatePct).toBe(4.25);
    // 235 months / 12 = 19.583..., never rounded to whole years.
    expect(phone.mortgageTermYears).toBe(235 / 12);
  });

  it("a date before the earliest supported tax year reads the same on both paths", () => {
    expectSameSavedHalf(rowsFrom(SAMPLE_HOUSEHOLDS.renter.fixture), "2019-06-01T12:00:00Z");
  });
});
