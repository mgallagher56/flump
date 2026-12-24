import { newAccountForm } from "@flump/finance-engine/account-form";
import type { MortgageEditFormProps } from "./MortgageEditForm";

const noop = () => undefined;

const HOME = {
  isBtl: false,
  accounts: [{ value: "m1", label: "Residential mortgage (£186,000)" }],
  accountId: "m1",
  onSelectAccount: noop,
  saved: {
    mortgage: {
      ...newAccountForm({ initialType: "Mortgage" }),
      name: "Residential mortgage",
      balance: "186000",
      interestRate: "4.5",
      monthlyContribution: "1250",
      termYears: "18",
      termExtraMonths: "2",
      fixedRateEndDate: "2028-07-20",
      repaymentType: "repayment",
    },
    homeValue: 310_000,
    propertyId: "",
  },
  mortgageType: "repayment",
  properties: null,
  homeSharePercent: null,
  mortgageSharePercent: null,
  onSave: () => Promise.resolve(null),
  onCancel: noop,
} satisfies MortgageEditFormProps;

const BTL = {
  ...HOME,
  isBtl: true,
  accounts: [{ value: "m1", label: "Flat mortgage (£120,000)" }],
  saved: {
    mortgage: {
      ...HOME.saved.mortgage,
      name: "Flat mortgage",
      balance: "120000",
      interestRate: "5",
      monthlyContribution: "",
      repaymentType: "interest-only",
    },
    homeValue: 230_000,
    propertyId: "",
  },
  mortgageType: "interest-only",
} satisfies MortgageEditFormProps;
export const mortgageEditFormStates = {
  home: HOME,
  noPayment: {
    ...HOME,
    saved: { ...HOME.saved, mortgage: { ...HOME.saved.mortgage, monthlyContribution: "" } },
  },
  chooseHome: {
    ...HOME,
    properties: [
      { id: "p1", name: "Home" },
      { id: "p2", name: "Cottage" },
    ],
  },
  noneFree: { ...HOME, properties: [] },
  buyToLet: BTL,
  offline: { ...HOME, offline: true },
  savesLater: { ...HOME, savesLater: true },
} satisfies Record<string, MortgageEditFormProps>;
