import { CreateAccountResponse, UpdateAccountResponse } from "@flump/api-contract";
import { isAccountFormState, isAccountFormTries, saveNewAccount } from "@flump/finance-engine";
import type { AccountBody, AddedAccount, SaveAnswer } from "@flump/finance-engine";
import { backendFetch } from "~/services/backend-client.server";
import { saveRefusalOf } from "~/services/backend-error";
import { versionEtag } from "~/services/conflict";
import { jsonOf, notSavedOf } from "~/services/settled-save.server";
import type { SaveNotDone } from "~/services/settled-save.server";

/**
 * Adds an account with one key for the opening of the form, settling an earlier try whose answer
 * was lost when the form posts what it held then (`saveNewAccount`). Returns the account added, or
 * the answer for a save that did not go through.
 */
export async function addAccount(input: {
  formData: FormData;
  token: string;
  body: AccountBody;
  key: string | undefined;
}): Promise<{ added: AddedAccount | null } | SaveNotDone> {
  const { formData, token, body, key } = input;
  let added: AddedAccount | null = null;
  const send = async (
    sent: AccountBody,
    idempotencyKey: string | undefined,
  ): Promise<SaveAnswer<AddedAccount>> => {
    let replayed = false;
    const saved = await backendFetch("/accounts", {
      accessToken: token,
      method: "POST",
      schema: CreateAccountResponse,
      body: sent,
      idempotencyKey,
      onReplayed: () => {
        replayed = true;
      },
    });
    added = saved;
    return { saved, replayed };
  };
  const current = jsonOf(formData.get("current"));
  const tries = jsonOf(formData.get("tries"));
  if (!isAccountFormState(current)) {
    // No form to carry an earlier try on with: this request alone.
    await send(body, key);
    return { added };
  }
  const saved = await saveNewAccount({
    current,
    tries: isAccountFormTries(tries) ? tries : [],
    key,
    send,
    update: async (account, changes) => {
      await backendFetch(`/accounts/${encodeURIComponent(account.id)}`, {
        accessToken: token,
        method: "PATCH",
        schema: UpdateAccountResponse,
        ifMatch: versionEtag(account.updatedAt),
        body: changes,
      });
    },
    refusalOf: saveRefusalOf,
  });
  return notSavedOf(saved) ?? { added };
}
