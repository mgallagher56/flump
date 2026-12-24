import { ACCOUNT_FORM, saveFailedMessage } from "@flump/copy/accountForms";
import { EDIT_MORTGAGE } from "@flump/copy/mortgage";
import { splitClosedAccounts } from "@flump/finance-engine/check-in";
import { propertyForMortgage } from "@flump/finance-engine/mortgage";
import type { MortgagePageFromRows, MortgagePageRow } from "@flump/finance-engine/mortgage";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useState } from "react";
import { useAccountWrites } from "../../data/accountWrites";
import type { AccountWriteResult } from "../../data/accountWrites";
import { queryKeys } from "../../data/queryKeys";
import type { FormAccount } from "../accounts/useAccountForm";
import { addPropertyRequest, changedHomeValue, mortgageChanges } from "./mortgageEditModel";
import type { MortgageEdit } from "./mortgageEditModel";

export type MortgageSaveResult =
  | { status: "saved"; fields: ReadonlyArray<string>; kept: boolean }
  | { status: "failed"; message: string; mortgageStored: boolean };

const landed = (result: { status: string }) =>
  result.status === "saved" || result.status === "kept";

const problem = (result: AccountWriteResult | { status: "savedEarlier" }): string => {
  if (result.status === "conflict") {
    return ACCOUNT_FORM.conflict;
  }
  if (result.status === "savedEarlier") {
    return ACCOUNT_FORM.savedEarlier;
  }
  return saveFailedMessage(result.status === "failed" ? result.kind : "client");
};

const failed = (message: string, mortgageStored = false): MortgageSaveResult => ({
  status: "failed",
  message,
  mortgageStored,
});
export function useSaveMortgageEdit() {
  const writes = useAccountWrites();
  const queryClient = useQueryClient();
  const [addKey] = useState(() => Crypto.randomUUID());
  const propertyNow = async (page: MortgagePageFromRows, row: FormAccount) => {
    await queryClient.refetchQueries({ queryKey: queryKeys.accounts() });
    const rows = queryClient.getQueryData<Array<MortgagePageRow>>(queryKeys.accounts()) ?? [];
    const open = splitClosedAccounts(rows).open;
    return propertyForMortgage(open, open.find((a) => a.id === row.id) ?? null, page.category);
  };

  return async (
    page: MortgagePageFromRows,
    row: FormAccount,
    opened: MortgageEdit,
    edit: MortgageEdit,
  ): Promise<MortgageSaveResult> => {
    const changes = mortgageChanges(opened, edit);
    const value = page.homeAmbiguous ? null : changedHomeValue(opened, edit);
    const property =
      value !== null && page.propertyChoice.status === "none"
        ? await propertyNow(page, row)
        : page.propertyChoice;
    const valueField = page.isBtl ? "propertyValue" : "homeValue";
    if (value !== null && property.status === "ambiguous") {
      return failed(ACCOUNT_FORM.conflict);
    }
    if (value !== null && property.status === "none") {
      const request = addPropertyRequest(row, opened, edit);
      if (!request) {
        return failed(saveFailedMessage("client"));
      }
      const added = await writes.saveHomePair({ ...request, tries: [], key: `${addKey}:home` });
      return added.status === "saved"
        ? { status: "saved", fields: [...Object.keys(changes), valueField], kept: false }
        : failed(problem(added));
    }
    const fields = Object.keys(changes);
    let kept = false;
    if (fields.length > 0) {
      const saved = await writes.update(row.id, changes, row.updatedAt);
      if (!landed(saved)) {
        return failed(problem(saved));
      }
      kept = saved.status === "kept";
    }
    if (value === null || property.status !== "one" || !property.account.id) {
      return { status: "saved", fields, kept };
    }
    const { id, updatedAt } = property.account;
    const saved = await writes.update(
      id,
      { balance: value },
      typeof updatedAt === "string" ? updatedAt : null,
    );
    if (!landed(saved)) {
      return fields.length > 0
        ? failed(EDIT_MORTGAGE.homeValueNotSaved, true)
        : failed(problem(saved));
    }
    return {
      status: "saved",
      fields: [...fields, valueField],
      kept: kept || saved.status === "kept",
    };
  };
}
