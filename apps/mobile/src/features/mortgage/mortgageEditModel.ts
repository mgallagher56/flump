import {
  accountFormFromSaved,
  homeFormFromPair,
  homeFormToSave,
  isBuyToLetAccount,
  propertyPrefillFor,
} from "@flump/finance-engine/account-form";
import type {
  AccountFormState,
  HomeFormState,
  HomePairBody,
} from "@flump/finance-engine/account-form";
import { monthlyMortgagePayment } from "@flump/finance-engine/mortgage";
import type { MortgagePageFromRows, RepaymentType } from "@flump/finance-engine/mortgage";
import { buildAccountRequest } from "../accounts/accountFormModel";
import type { FormAccount } from "../accounts/useAccountForm";

export interface MortgageEdit {
  mortgage: AccountFormState;
  homeValue: number | null;
  propertyId: string;
}

const MAX_TERM_MONTHS = 600;

const above0 = (text: string): boolean => Number(text) > 0;

export function openMortgageEdit(page: MortgagePageFromRows, row: FormAccount): MortgageEdit {
  return {
    mortgage: {
      ...accountFormFromSaved(row),
      balance: page.loanAmount > 0 ? String(page.loanAmount) : "",
    },
    homeValue: page.savedPropertyValue > 0 ? page.savedPropertyValue : null,
    propertyId: "",
  };
}

const typedTermMonths = ({ termYears, termExtraMonths }: AccountFormState): number =>
  Math.min(MAX_TERM_MONTHS, Number(termYears) * 12 + Number(termExtraMonths));

export function typedPayment(mortgage: AccountFormState, type: RepaymentType): number | null {
  const payment = monthlyMortgagePayment(
    Number(mortgage.balance),
    Number(mortgage.interestRate),
    typedTermMonths(mortgage) / 12,
    type,
  );
  return payment > 0 ? payment : null;
}
function keepEmptied(opened: AccountFormState, typed: AccountFormState): AccountFormState {
  const months = typedTermMonths(typed);
  const sameTerm =
    typed.termYears === opened.termYears && typed.termExtraMonths === opened.termExtraMonths;
  const term =
    sameTerm || !(months > 0)
      ? { termYears: opened.termYears, termExtraMonths: opened.termExtraMonths }
      : { termYears: String(Math.floor(months / 12)), termExtraMonths: String(months % 12) };
  const noPayment = above0(opened.monthlyContribution) ? "" : opened.monthlyContribution;
  return {
    ...typed,
    ...term,
    balance: above0(typed.balance) ? typed.balance : opened.balance,
    interestRate: above0(typed.interestRate) ? typed.interestRate : opened.interestRate,
    monthlyContribution: above0(typed.monthlyContribution) ? typed.monthlyContribution : noPayment,
  };
}
export function mortgageChanges(opened: MortgageEdit, edit: MortgageEdit) {
  const request = buildAccountRequest({
    editing: true,
    opened: opened.mortgage,
    current: keepEmptied(opened.mortgage, edit.mortgage),
    linkedAccountId: edit.propertyId || opened.mortgage.linkedAccountId,
    homeValue: null,
    showHomeValue: false,
  });
  return request.kind === "update" ? request.body : {};
}
export const changedHomeValue = (opened: MortgageEdit, edit: MortgageEdit): number | null =>
  edit.homeValue !== null && edit.homeValue > 0 && edit.homeValue !== opened.homeValue
    ? edit.homeValue
    : null;
export function addPropertyRequest(
  row: FormAccount,
  opened: MortgageEdit,
  edit: MortgageEdit,
): { body: HomePairBody; current: HomeFormState } | null {
  const pair = { property: null, mortgage: { ...row, updatedAt: row.updatedAt ?? undefined } };
  const named = propertyPrefillFor([{ ...row, type: "Mortgage", linkedAccountId: null }]);
  const start: HomeFormState = {
    ...homeFormFromPair(pair),
    name: named.name,
    kind: isBuyToLetAccount(row) ? "rental" : "home",
  };
  const withMortgage = (mortgage: AccountFormState): HomeFormState => ({
    ...start,
    owed: mortgage.balance,
    interestRate: mortgage.interestRate,
    monthlyPayment: mortgage.monthlyContribution,
    repaymentType: mortgage.repaymentType,
    termYears: mortgage.termYears,
    termExtraMonths: mortgage.termExtraMonths,
    fixedRateEndDate: mortgage.fixedRateEndDate,
  });
  const current = {
    ...withMortgage(keepEmptied(opened.mortgage, edit.mortgage)),
    value: String(edit.homeValue ?? ""),
  };
  const body = homeFormToSave({
    pair,
    opened: withMortgage(opened.mortgage),
    current,
    unsettled: false,
  });
  return body ? { body, current } : null;
}
