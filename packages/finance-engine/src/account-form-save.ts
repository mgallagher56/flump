/**
 * Adding an account when an earlier try may have saved (`settled-save.ts`). The add is a
 * `POST /accounts`; what has changed since a try that landed is saved on top of it as an edit of
 * the account it made, at the version it was made with.
 */
import { accountFormToSend, accountRequestFrom, newAccountForm } from "./account-form.js";
import type { AccountFormState, AccountRequest } from "./account-form.js";
import { isWholeForm, rememberedAddKey, saveOnce, settledOnTop } from "./settled-save.js";
import type { SaveOnce, SaveTry, SettledSave } from "./settled-save.js";

/** What an add or an edit sends for one account. */
export type AccountBody = Extract<AccountRequest, { kind: "create" }>["body"];

/** The account a save made. */
export interface AddedAccount {
  id: string;
  updatedAt?: string | null;
}

type SendAdd = SaveOnce<AccountBody, SaveTry<AccountBody, AccountFormState>, AddedAccount>;

interface AccountFormSave extends Pick<SendAdd, "key" | "send" | "refusalOf"> {
  current: AccountFormState;
  /** What the form held at each earlier save sent with this key, oldest first. */
  tries: ReadonlyArray<AccountFormState>;
  /** `PATCH /accounts/:id` at the version the account was made with. Throws as `send` does. */
  update: (account: AddedAccount, body: AccountBody) => Promise<void>;
}

/** The body of the save from one set of values, from others when it is an edit. */
const bodyOf = (current: AccountFormState, landed?: AccountFormState): AccountBody | null => {
  const editing = landed !== undefined;
  const values = accountFormToSend({
    editing,
    opened: landed ?? current,
    current,
    linkedAccountId: current.linkedAccountId,
  });
  const request = accountRequestFrom({
    editing,
    get: (key) => values[key] ?? null,
    homeValue: null,
  });
  return request.kind === "create" || request.kind === "update" ? request.body : null;
};

const asTry = (state: AccountFormState): SaveTry<AccountBody, AccountFormState> => ({
  body: bodyOf(state) ?? {},
  state,
});

/** An edit leaves an empty balance or share as it is saved, so it cannot take back one that landed. */
const emptiesFigure = (landed: AccountFormState, current: AccountFormState): boolean =>
  (landed.balance !== "" && current.balance === "") ||
  (current.ownership === "joint" && landed.sharePercent !== null && current.sharePercent === null);

export async function saveNewAccount(input: AccountFormSave): Promise<SettledSave> {
  const { current, tries, key, send, update, refusalOf } = input;
  const landed = await saveOnce({
    body: asTry(current).body,
    tries: tries.map(asTry),
    key,
    send,
    refusalOf,
  });
  if (landed.status !== "landed") {
    return landed;
  }
  const { earlier, saved, later } = landed;
  if (emptiesFigure(earlier.state, current)) {
    return { status: "savedEarlier" };
  }
  const changes = bodyOf(current, earlier.state);
  // A try after the one that landed may have been saved on top of it: with nothing to change, an
  // edit with no fields still finds out, by the account's version.
  if (!changes && later.length === 0) {
    return { status: "saved" };
  }
  try {
    await update(saved, changes ?? {});
    return { status: "saved" };
  } catch (error) {
    return settledOnTop({ status: "failed", error }, refusalOf);
  }
}

/** Whether a posted value is a whole form, each field of its own kind. */
export const isAccountFormState = (raw: unknown): raw is AccountFormState =>
  isWholeForm(raw, newAccountForm({}, { potStatus: true }), ["sharePercent", "isCurrent"]);

export const isAccountFormTries = (raw: unknown): raw is Array<AccountFormState> =>
  Array.isArray(raw) && raw.every(isAccountFormState);

/** The key for adding an account. */
export const accountAddKey = rememberedAddKey();
