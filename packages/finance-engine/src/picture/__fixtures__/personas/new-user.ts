import { NET_WORTH_BASIS_WITH_PENSION } from "../../../net-worth-basis.js";
import type { PersonaFixture } from "../types.js";

/** New user: the salary is the only answer given. Every other fact is null, not defaulted. */
export const newUser: PersonaFixture = {
  netWorthBasis: NET_WORTH_BASIS_WITH_PENSION,
  profile: {
    annualSalary: 32_000,
    employmentType: null,
    taxRegion: null,
    studentLoanPlans: null,
    pensionPercent: null,
    isSalarySacrifice: null,
    monthlyTakeHome: null,
    housingStatus: null,
    monthlyHousingCost: null,
    propertyOwnershipShare: null,
  },
  accounts: [],
  details: [],
  budget: [],
  taxRecords: [],
};
