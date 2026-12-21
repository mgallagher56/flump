import {
  compareAvalancheAndSnowball,
  debtPageDebts,
  debtScenarioOutcome,
  selectDebtPage,
} from "@flump/finance-engine";
import type { FigureWorking } from "@flump/finance-engine";
import type { DebtItem, DebtPageDebt, OverdrawnCurrentAccount } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import {
  Button,
  CollapsibleDrawer,
  ConfirmDialog,
  DebtHelpLink,
  EmptyState,
  PageBody,
  PageHeader,
  ProjectionNotice,
  ScenarioZone,
} from "@repo/ui";
import type { PageAction } from "@repo/ui";
import type { ToolSlug } from "@repo/ui/tools";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { Link, useFetcher, useLoaderData } from "react-router";
import { AddDebtDialog } from "~/features/debt/components/AddDebtDialog/AddDebtDialog";
import type { DebtOwnership } from "~/features/debt/components/AddDebtDialog/AddDebtDialog";
import { DebtAccountsList } from "~/features/debt/components/DebtAccountsList/DebtAccountsList";
import { DebtSummary } from "~/features/debt/components/DebtSummary/DebtSummary";
import { PayExtraTool } from "~/features/debt/components/PayExtraTool/PayExtraTool";
import { UkDebtInstrumentsCard } from "~/features/debt/components/UkDebtInstrumentsCard/UkDebtInstrumentsCard";
import {
  debtItemToAccountPayload,
  debtTypeToAccountSubtype,
} from "~/features/debt/utils/debtAccountMapping";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { useAddParam } from "~/hooks/useAddParam";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useScenarioState } from "~/hooks/useScenarioState";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.debt";
import { versionField } from "~/services/conflict";
import {
  emptyStack,
  emptyWrap,
  errorBanner,
  overdrawnNote,
  pageRoot,
  plainLink,
} from "./DebtContainer.styles";

/** The overpay-or-save calculator (D5 replaces the debt "into savings" tool with this link). */
const OVERPAY_OR_SAVE_SLUG: ToolSlug = "mortgage-overpayment-vs-isa-calculator";

const SAVED_SCENARIO = { extraPayment: 0, strategy: "avalanche" as "avalanche" | "snowball" };

/**
 * Under "No debts added" when a current account is below zero: it lowers the net worth on Home
 * (DECISIONS.md D8; Home's "What you owe" strip went on 21 Dec 2026, owner answer 7B), so the
 * page says where it counts. Words only, no figure here.
 */
const overdrawnCurrentSentence = (count: number, amount: string): string =>
  count === 1
    ? `Your current account is ${amount} below zero. That is counted in your net worth on Home.`
    : `Your current accounts are ${amount} below zero in total. That is counted in your net worth on Home.`;

const SAVE_ERROR_FALLBACK = "We could not save that debt. Nothing has changed. Try again.";

export const DebtContainer: FC = () => {
  const loaderData = useLoaderData<any>();
  const { formatCurrency } = useFormatCurrency();
  const { profile } = useUserProfile();
  const partnerMode = Boolean(profile?.partnerMode);

  const debtInputs = loaderData?.debtInputs as
    | {
        monthlySurplus: number | null;
        monthlySurplusLeavesOut?: string | null;
        liquidSavings: number;
        monthlyEssentialExpenses: number | null;
        totalDebt?: number;
        totalDebtWorking?: FigureWorking | null;
      }
    | undefined;
  const budgetLeftOver = debtInputs?.monthlySurplus ?? null;
  const budgetLeftOverNote = debtInputs?.monthlySurplusLeavesOut ?? null;

  // Debts come straight from the user's liability accounts. Add, edit and delete persist through
  // the route action, and the loader revalidation refreshes this list. Balances are amounts owed:
  // liabilities are stored negative (#665), so every figure below uses the absolute value.
  const accounts = loaderData?.accounts;
  const accountDetails = loaderData?.accountDetails;
  // Each row's minimum is at the user's share. The edit form also gets the whole stored payment
  // and the ownership, so a joint debt is edited and saved whole (SD-7).
  const debts = useMemo<Array<DebtPageDebt>>(
    () => debtPageDebts(accounts, accountDetails),
    [accounts, accountDetails],
  );
  // Current accounts below zero (the loader's, from the engine): listed read-only after the debts,
  // each linking to its account.
  const overdrawnAccounts: ReadonlyArray<OverdrawnCurrentAccount> =
    useLoaderData<typeof loader>()?.overdrawnAccounts ?? [];
  // Each debt's paid-off-by month, keyed by account id (the loader's).
  const payoffMonths: Readonly<Record<string, string>> =
    useLoaderData<typeof loader>()?.payoffMonths ?? {};

  // Scenario state: container memory only (shared hook). It never reaches the hero, the KPI
  // strip, the saved list, the URL, storage or the network, and it starts at £0.
  const scenario = useScenarioState(SAVED_SCENARIO);
  const extraPayment = scenario.values.extraPayment;
  const selectedStrategy = scenario.values.strategy;
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const comparison = useMemo(
    () => compareAvalancheAndSnowball(debts, extraPayment),
    [debts, extraPayment],
  );
  // Saved figures (minimum payments only) and the page's sums. Total debt is the picture's
  // figure, so an overdrawn current account counts here as it does on the dashboard (it is never
  // a payoff item, so the schedules leave it out).
  const saved = useMemo(
    () =>
      selectDebtPage({
        debts,
        accounts,
        totalDebt: debtInputs?.totalDebt,
        totalDebtWorking: debtInputs?.totalDebtWorking,
      }),
    [debts, accounts, debtInputs?.totalDebt, debtInputs?.totalDebtWorking],
  );
  const activeResult =
    selectedStrategy === "avalanche" ? comparison.avalanche : comparison.snowball;
  const { payoffBalance, totalDebt, hasDebts, overdrawnCurrentCount, aprUnknown } = saved;
  const { minimumEstimated, missingAprIds } = saved;
  const totalMin = saved.monthlyMinimumTotal;
  const overdrawnCurrentTotal =
    typeof loaderData?.overdrawnCurrentTotal === "number" ? loaderData.overdrawnCurrentTotal : null;

  // Scenario outcome only; empty (nothing announced) until the extra payment is above £0.
  const outcome = debtScenarioOutcome({
    hasDebts,
    isModified: scenario.isModified,
    extraPayment,
    aprUnknown,
    minimumEstimated,
    active: activeResult,
  });
  const debtHeadline = outcome
    ? `debt-free by ${outcome.debtFreeDate}, total interest ${formatCurrency(outcome.totalInterest)}`
    : "";

  const fetcher = useFetcher();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const returnFocusToEdit = useRef<string | null>(null);
  const confirmDeleteIdRef = useRef<string | null>(null);
  confirmDeleteIdRef.current = confirmDeleteId;
  const deleteOutcome = useFetcherOutcome(fetcher, {
    onSuccess: () => {
      // The deleted debt's Edit button is gone, so focus falls back to the list heading.
      returnFocusToEdit.current = confirmDeleteIdRef.current;
      setConfirmDeleteId(null);
    },
  });
  // An edit resolves once its save answers: null when saved, else the message to show in the
  // dialog, which stays open with what was typed (a 412 has reloaded the saved debts by then).
  const settleUpdate = useRef<((error: string | null) => void) | null>(null);
  const updateOutcome = useFetcherOutcome(fetcher, {
    onSuccess: () => {
      settleUpdate.current?.(null);
      settleUpdate.current = null;
    },
  });
  useEffect(() => {
    if (updateOutcome.error === null) {
      return;
    }
    settleUpdate.current?.(updateOutcome.error);
    settleUpdate.current = null;
  }, [updateOutcome.error]);
  const debtToDelete = debts.find((d) => d.id === confirmDeleteId);
  // The confirm dialog opens from the edit dialog's "Delete debt", which is gone by then, so a
  // cancelled delete returns focus to that debt's Edit button instead of the page.
  useEffect(() => {
    if (confirmDeleteId !== null) {
      return;
    }
    const id = returnFocusToEdit.current;
    if (!id) {
      return;
    }
    returnFocusToEdit.current = null;
    // After the dialog's own focus return, which runs on a zero timeout as it unmounts.
    const timer = setTimeout(() => {
      const edit = document.querySelector<HTMLElement>(`[data-debt-edit="${CSS.escape(id)}"]`);
      // The last debt deleted: the empty state's "Add a debt" takes focus.
      const fallback =
        document.getElementById("debt-accounts-heading") ??
        document.querySelector<HTMLElement>("[data-debt-empty-action]");
      (edit ?? fallback)?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [confirmDeleteId]);
  const failedResult = fetcher.data as { success?: boolean; error?: string } | undefined;
  const saveError =
    debtToDelete === undefined && failedResult?.success === false
      ? (failedResult.error ?? SAVE_ERROR_FALLBACK)
      : null;

  const handleAddDebt = (newDebt: Omit<DebtItem, "id"> & DebtOwnership) => {
    const payload = debtItemToAccountPayload(newDebt);
    const accountSubtype = debtTypeToAccountSubtype(newDebt.type);
    void fetcher.submit(
      {
        intent: "createDebt",
        name: payload.name,
        type: payload.type,
        balance: String(payload.balance),
        interestRate: payload.interestRate === null ? "" : String(payload.interestRate),
        monthlyContribution:
          payload.monthlyContribution === null ? "" : String(payload.monthlyContribution),
        creditLimit: payload.creditLimit === null ? "" : String(payload.creditLimit),
        promoZeroPercentUntil: payload.promoZeroPercentUntil ?? "",
        ...(accountSubtype ? { accountSubtype } : {}),
        ...(newDebt.ownership === "joint"
          ? { ownership: "joint", sharePercent: String(newDebt.sharePercent ?? "") }
          : {}),
      },
      { method: "POST", action: "/app/debt" },
    );
  };

  const handleConfirmDelete = (id: string) => {
    deleteOutcome.begin();
    void fetcher.submit(
      { intent: "deleteDebt", accountId: id },
      { method: "POST", action: "/app/debt" },
    );
  };

  // Sends only the fields that changed. A balance is the whole amount owed, as the form shows it.
  const handleUpdateDebt = (
    id: string,
    updates: Partial<DebtItem> & DebtOwnership,
  ): Promise<string | null> | undefined => {
    const current = debts.find((d) => d.id === id);
    if (!current) {
      return;
    }
    const payload = debtItemToAccountPayload({ ...current, ...updates });
    const fields: Record<string, string> = { intent: "updateDebt", accountId: id };
    if ("name" in updates) {
      fields.name = payload.name;
    }
    if ("balance" in updates) {
      fields.balance = String(payload.balance);
    }
    if (updates.ownership !== undefined) {
      fields.ownership = updates.ownership;
      if (updates.ownership === "joint" && updates.sharePercent != null) {
        fields.sharePercent = String(updates.sharePercent);
      }
    }
    if ("apr" in updates || "aprKnown" in updates) {
      fields.interestRate = payload.interestRate === null ? "" : String(payload.interestRate);
    }
    if ("minimumPayment" in updates || "minimumPaymentEstimated" in updates) {
      fields.monthlyContribution =
        payload.monthlyContribution === null ? "" : String(payload.monthlyContribution);
    }
    if ("creditLimitGbp" in updates) {
      fields.creditLimit = payload.creditLimit === null ? "" : String(payload.creditLimit);
    }
    if ("promoAprExpiryDate" in updates) {
      fields.promoZeroPercentUntil = payload.promoZeroPercentUntil ?? "";
    }
    if (Object.keys(fields).length === 2) {
      return;
    }
    // The saved account's version, so a change made elsewhere is not overwritten.
    Object.assign(fields, versionField(accounts?.find((a) => String(a.id) === id)));
    updateOutcome.begin();
    void fetcher.submit(fields, { method: "POST", action: "/app/debt" });
    return new Promise((resolve) => {
      settleUpdate.current = resolve;
    });
  };

  // "?add=1" (the phone quick action "Add a debt") opens the add dialog.
  useAddParam(() => setIsAddModalOpen(true));
  // The page's main action, decided once: on "Your debts" from md, in the phone quick actions menu
  // below md.
  const pageActions: Array<PageAction> = [
    {
      id: "debt-add",
      label: "Add a debt",
      icon: Plus,
      onSelect: () => setIsAddModalOpen(true),
      quickAction: "addDebt",
    },
  ];
  const header = (
    <PageHeader
      titleAside={<PageHelp page="debt" />}
      // With no debts the empty state holds the one "Add a debt" button.
      pageActions={hasDebts ? pageActions : undefined}
      description={
        // The empty state below carries the explanation, so the header does not repeat it.
        hasDebts
          ? "What you owe, and an estimate of when it would be paid off at minimum payments."
          : undefined
      }
      // The page icon, empty or filled in; the empty state below has none, so one is in view.
      illustration="empty-debt"
      title="Cards and loans"
    />
  );

  const errorAlert = saveError ? (
    <p className={errorBanner} role="alert">
      {saveError}
    </p>
  ) : null;

  return (
    <PageBody className={pageRoot}>
      {/* With no debts the header and empty state sit together, as on the mortgage page, so both
          empty pages start at the same height. */}
      {hasDebts ? header : null}
      {hasDebts ? errorAlert : null}

      {hasDebts ? (
        <>
          <DebtSummary
            debtCount={debts.length}
            debtFreeDate={saved.debtFreeDate}
            minimumEstimated={minimumEstimated}
            missingAprCount={missingAprIds.length}
            monthlyMinimumTotal={totalMin}
            payoffAchievable={saved.payoffAchievable}
            promoRevertAssumed={saved.promoRevertAssumed.length > 0}
            totalDebt={totalDebt}
            workings={saved.workings}
            onAddRate={() => setEditingId(missingAprIds[0] ?? null)}
          />

          <DebtAccountsList
            partnerMode={partnerMode}
            debts={debts}
            overdrawnAccounts={overdrawnAccounts}
            payoffMonths={payoffMonths}
            editingId={editingId}
            onDeleteDebt={(id) => setConfirmDeleteId(id)}
            onEditingIdChange={setEditingId}
            onUpdateDebt={handleUpdateDebt}
            pageActions={pageActions}
          />

          <ScenarioZone
            announcement={debtHeadline}
            notice={
              <ProjectionNotice
                lead={
                  [
                    budgetLeftOver === null
                      ? "We do not know what you have left over each month, so these results assume you can afford the extra payment you choose."
                      : "",
                    aprUnknown
                      ? "Some debts have no APR set, so the estimate uses 0% for them and the real dates may be later."
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
              />
            }
            footer={
              // The same control as the mortgage page's zone footer.
              <Button
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => {
                  const heading = document.getElementById("debt-accounts-heading");
                  heading?.scrollIntoView?.({ block: "start" });
                  heading?.focus();
                }}
              >
                Update your details
              </Button>
            }
            collapsible
            isModified={scenario.isModified}
            intro="See how it would change your debt-free date."
            showLabel="Show estimate: pay more each month"
            summary={
              debtHeadline
                ? `Your illustration: ${formatCurrency(extraPayment)} extra a month, ${debtHeadline}.`
                : `Starting from your debts of ${formatCurrency(totalDebt)} and minimum payments of ${formatCurrency(totalMin)} a month.`
            }
            title="Estimate a change"
            onReset={scenario.reset}
          >
            <PayExtraTool
              budgetLeftOver={budgetLeftOver}
              budgetLeftOverNote={budgetLeftOverNote}
              comparison={comparison}
              extraPayment={extraPayment}
              interestKnown={!aprUnknown && !minimumEstimated}
              selectedStrategy={selectedStrategy}
              startBalance={payoffBalance}
              onChangeExtraPayment={(amount) => scenario.set("extraPayment", amount)}
              onSelectStrategy={(strategy) => scenario.set("strategy", strategy)}
            />
          </ScenarioZone>

          <p>
            <Link className={plainLink} to={`/tools/${OVERPAY_OR_SAVE_SLUG}`}>
              Compare paying off early with saving
            </Link>
          </p>

          <CollapsibleDrawer title="UK debt calculators" variant="quiet">
            <UkDebtInstrumentsCard />
          </CollapsibleDrawer>
        </>
      ) : (
        <div className={emptyStack}>
          {header}
          {errorAlert}
          <div className={emptyWrap}>
            <EmptyState
              action={
                <Button
                  data-debt-empty-action=""
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                >
                  Add a debt
                </Button>
              }
              description="Add a credit card or loan to see when it would be paid off at your minimum payments."
              id="debt-empty"
              title="No debts added"
            />
            {overdrawnCurrentCount > 0 &&
            overdrawnCurrentTotal !== null &&
            overdrawnCurrentTotal > 0 ? (
              <p className={overdrawnNote} id="debt-overdrawn-current">
                {overdrawnCurrentSentence(
                  overdrawnCurrentCount,
                  formatCurrency(overdrawnCurrentTotal),
                )}
              </p>
            ) : null}
          </div>
        </div>
      )}

      {/* Shown to every user in the same place, never triggered by their figures (R3 exception, R4). */}
      <DebtHelpLink />

      <ConfirmDialog
        scope="single"
        confirmLabel="Delete debt"
        description="Its history will be deleted too. This cannot be undone."
        error={deleteOutcome.error}
        open={debtToDelete !== undefined}
        pending={deleteOutcome.pending}
        title={`Delete ${debtToDelete?.name ?? "debt"}?`}
        tone="danger"
        onConfirm={() => {
          if (confirmDeleteId) {
            handleConfirmDelete(confirmDeleteId);
          }
        }}
        onOpenChange={(open) => {
          if (!open) {
            returnFocusToEdit.current = confirmDeleteId;
            setConfirmDeleteId(null);
            deleteOutcome.dismiss();
          }
        }}
      />

      <AddDebtDialog
        partnerMode={partnerMode}
        isOpen={isAddModalOpen}
        onAddDebt={handleAddDebt}
        onClose={() => setIsAddModalOpen(false)}
      />
    </PageBody>
  );
};

export default DebtContainer;
