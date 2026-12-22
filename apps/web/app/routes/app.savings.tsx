import {
  CreateAccountResponse,
  DeleteAccountResponse,
  UpdateAccountResponse,
} from "@flump/api-contract";
import type { ReactElement } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data } from "react-router";
import SavingsContainer from "~/containers/savings/SavingsContainer";
import { accountFieldsFromForm } from "~/features/accounts/accountFormBody";
import { isGoalIntent, loadUserGoals, runGoalIntent } from "~/features/savings/goalActions.server";
import { backendFetch, loadWorkspacePicture } from "~/services/backend-client.server";
import { ifMatchFromForm, revalidateOnConflict } from "~/services/conflict";
import { actionErrorResponse } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { knownOrNull } from "~/utils/financialPicture";
import { roundTo2dp } from "~/utils/roundTo2dp";

/** Ownership and share, as the shared account form reads them: a sole account clears the share. */
const ownershipFields = (formData: FormData) => {
  const { ownership, sharePercent } = accountFieldsFromForm(formData);
  return {
    ...(ownership !== undefined ? { ownership } : {}),
    ...(sharePercent !== undefined && !(ownership === "sole" && !formData.has("sharePercent"))
      ? { sharePercent }
      : {}),
  };
};

export const meta: MetaFunction = () => [{ title: "Your savings | Flump" }];

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const formData = await args.request.formData();
  const intent = formData.get("intent");
  const accountId = formData.get("accountId");

  const token = requireAccessToken({ accessToken });

  try {
    if (isGoalIntent(intent)) {
      await runGoalIntent(intent, formData, token);
      return data({ success: true });
    }
    if (intent === "createSavingsAccount") {
      const name = formData.get("name");
      const type = formData.get("type") || "Saving";
      const accountSubtype = formData.get("accountSubtype");
      const balance = formData.get("balance");
      const interestRate = formData.get("interestRate");
      const monthlyContribution = formData.get("monthlyContribution");

      const createBody = {
        name,
        type,
        ...(typeof accountSubtype === "string" && accountSubtype !== "" ? { accountSubtype } : {}),
        balance: balance ? roundTo2dp(Number(balance)) : 0,
        interestRate:
          interestRate !== null && interestRate !== "" ? roundTo2dp(Number(interestRate)) : null,
        monthlyContribution:
          monthlyContribution !== null && monthlyContribution !== ""
            ? roundTo2dp(Number(monthlyContribution))
            : null,
        // Left out of the request unless the switch is on.
        childMoney: formData.get("childMoney") === "true" || undefined,
        ...ownershipFields(formData),
      };
      await backendFetch(`/accounts`, {
        schema: CreateAccountResponse,
        accessToken: token,
        method: "POST",
        body: createBody,
      });
    } else if (intent === "updateSavingsAccount") {
      const name = formData.get("name");
      const type = formData.get("type");
      const accountSubtype = formData.get("accountSubtype");
      const balance = formData.get("balance");
      const interestRate = formData.get("interestRate");
      const monthlyContribution = formData.get("monthlyContribution");

      const updatePayload: Record<string, any> = {};
      if (name !== null && name !== undefined) {
        updatePayload.name = name;
      }
      if (type !== null && type !== undefined) {
        updatePayload.type = type;
      }
      if (accountSubtype !== null && accountSubtype !== undefined) {
        updatePayload.accountSubtype = accountSubtype !== "" ? accountSubtype : null;
      }
      const childMoney = formData.get("childMoney");
      if (childMoney === "true" || childMoney === "false") {
        updatePayload.childMoney = childMoney === "true";
      }
      // Sent only when the ownership or share changed (a joint account saved as an ISA is sole).
      Object.assign(updatePayload, ownershipFields(formData));
      if (balance !== null && balance !== undefined) {
        updatePayload.balance = roundTo2dp(Number(balance));
      }
      if (interestRate !== null && interestRate !== undefined) {
        updatePayload.interestRate = interestRate !== "" ? roundTo2dp(Number(interestRate)) : null;
      }
      if (monthlyContribution !== null && monthlyContribution !== undefined) {
        updatePayload.monthlyContribution =
          monthlyContribution !== "" ? roundTo2dp(Number(monthlyContribution)) : null;
      }

      await backendFetch(`/accounts/${encodeURIComponent(String(accountId ?? ""))}`, {
        schema: UpdateAccountResponse,
        accessToken: token,
        method: "PATCH",
        body: updatePayload,
        ifMatch: ifMatchFromForm(formData),
      });
    } else if (intent === "deleteAccount") {
      await backendFetch(`/accounts/${encodeURIComponent(String(accountId ?? ""))}`, {
        schema: DeleteAccountResponse,
        accessToken: token,
        method: "DELETE",
      });
    }

    return data({ success: true });
  } catch (error) {
    return actionErrorResponse(error);
  }
};

// A save refused with 412 reloads the saved data, so the form shows and sends the latest version.
export const shouldRevalidate = revalidateOnConflict;

export const loader = async (args: LoaderFunctionArgs) => {
  const [{ accounts, accountDetails, userProfile, budgetEntries, user, picture }, goals] =
    await Promise.all([loadWorkspacePicture(args), savingsGoals(args)]);

  return data({
    accounts,
    accountDetails,
    userProfile,
    budgetEntries,
    user,
    // The shared picture's savings figures (audit slice 3): the page shows these, not its own sums.
    // Only these leave the server, not the whole picture.
    savingsBalance: picture?.savings.balance ?? 0,
    savingsBalanceWorking: picture?.savings.working ?? null,
    isaAllowanceUsed: picture?.isaAllowanceUsed ?? null,
    isaAllowanceWorking: picture?.isaAllowanceWorking ?? null,
    // Breathing room as Budget shows it (owner answer 2C): the same engine figure, worked out with
    // the person's saved breathing room choices. Null while there are no essentials to cover.
    breathingRoomMonths: picture ? (knownOrNull(picture.monthsOfCover)?.months ?? null) : null,
    goals,
  });
};

/** The user's goals, read alongside the picture with the request's own session. */
async function savingsGoals(args: LoaderFunctionArgs) {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  return loadUserGoals(accessToken, args.request.signal);
}

const SavingsRoute = (): ReactElement => {
  return <SavingsContainer />;
};

export default SavingsRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
