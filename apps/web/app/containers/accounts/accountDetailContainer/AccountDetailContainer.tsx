import { CLOSE_ACCOUNT } from "@flump/copy/accountForms";
import { ACCOUNT, balanceDateLine as accountDateLine, heroSentences } from "@flump/copy/accounts";
import {
  ACCOUNT_SUBTYPE_LABEL,
  canAccountTakeNewGoal,
  canAccountTakePayoffGoal,
  accountCategory,
  categorizeAccountType,
  countsTowardNetWorth,
  DEFAULT_NET_WORTH_BASIS,
  describeJointShareOfWhole,
  describeJointWholeValue,
  goalMonthOf,
  isClosedAccount,
  isPayoffGoal,
  PAYOFF_GOAL_MORTGAGE_NOTE,
  payoffGoalDebtFromAccount,
  selectAccountBalance,
  selectPayoffGoal,
  selectSavingsGoals,
} from "@flump/finance-engine";
import type { NetWorthBasis } from "@flump/finance-engine";
import { Button, focusWithoutJump, HeroFigure, LiveRegion, PageBody, PageHeader } from "@repo/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FC } from "react";
import { Link, useFetcher, useLoaderData, useLocation } from "react-router";
import AccountDetails from "~/components/accounts/AccountDetails/AccountDetails";
import AddEditAccountsDialogBtn from "~/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { isLiabilityType } from "~/containers/accounts/utils";
import { accountListPageOf, accountWayBack } from "~/features/accounts/accountWayBack";
import { AccountGoalSection } from "~/features/accounts/components/AccountGoalSection/AccountGoalSection";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { CloseAccount } from "~/features/accounts/components/CloseAccount/CloseAccount";
import { QuickBalanceUpdate } from "~/features/accounts/components/QuickBalanceUpdate/QuickBalanceUpdate";
import { PayoffGoal } from "~/features/debt/components/PayoffGoal/PayoffGoal";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { SavingsGoals } from "~/features/savings/components/SavingsGoals/SavingsGoals";
import {
  definedFields,
  goalChangeFields,
  goalCreateFields,
} from "~/features/savings/goalFormFields";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useSavedProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.accounts.$account";
import { versionField } from "~/services/conflict";
import { offersBuyToLet } from "~/utils/buyToLetOffers";
import { notFound, ownerLink } from "./AccountDetailContainer.styles";

export interface BalanceDateInput {
  /** The current month and year on the Europe/London clock. */
  current: { month: number; year: number };
  /** The latest recorded month that is not in the future, or null with no history. */
  latest: { month: number; year: number; source?: string | null } | null;
}

/**
 * The line under the account hero that dates the figure (owner ruling 2026-11-15). The month is
 * named only when the figure is not from the current month ("As of October"); a calculated
 * balance says "Calculated for November"; a figure recorded this month shows the balance alone
 * (null). With no monthly balance at all the line says so.
 */
export const balanceDateLine = ({ current, latest }: BalanceDateInput): string | null =>
  accountDateLine(current, latest);

/** "Not counted in your net worth.": said under the hero when the user's choices leave it out. */
const NOT_COUNTED_TEXT = ACCOUNT.notCounted;

/** The page's other words. */
const ACCOUNT_DETAIL_COPY = ACCOUNT;

/**
 * Whether the user's net worth choices count this account (a student loan or pension is left out
 * by default).
 * `undefined` applies the default choices; `null` means the choices could not be read, so the
 * answer is unknown and this returns null.
 */
export const accountCounts = (
  account: { type?: unknown; childMoney?: boolean | null },
  basis: NetWorthBasis | null | undefined,
): boolean | null => {
  if (basis === null) {
    return null;
  }
  return countsTowardNetWorth(
    accountCategory({
      type: typeof account.type === "string" ? account.type : null,
      childMoney: account.childMoney,
    }),
    basis ?? DEFAULT_NET_WORTH_BASIS,
  );
};

/**
 * The type under the name, unless the name already says it: "Residential mortgage" hides
 * "Mortgage", "Student loan" hides "Student loan".
 */
export const typeSubtitle = (name: unknown, typeLabel: string): string | undefined =>
  String(name ?? "")
    .toLowerCase()
    .includes(typeLabel.trim().toLowerCase())
    ? undefined
    : typeLabel;

/** The page that owns this account's detail, with its quiet link text; null when none does. */
export const ownerPageFor = (type: unknown): { to: string; label: string } | null => {
  const category = categorizeAccountType(typeof type === "string" ? type : null);
  if (category === "mortgages") {
    return { to: "/app/mortgage", label: ACCOUNT.seeMortgage };
  }
  if (category === "debt" || category === "studentLoans") {
    return { to: "/app/debt", label: ACCOUNT.seeDebts };
  }
  return null;
};

/** Back to the list the account was opened from (`AccountRows` says which), else Accounts. */
const WayBack: FC = () => {
  const { to, label } = accountWayBack(useLocation().state);
  return <BackLink to={to}>{label}</BackLink>;
};

const AccountDetailContainer: FC = () => {
  const listPage = accountListPageOf(useLocation().state);
  const {
    account,
    accountDetails = [],
    accounts = [],
    basis,
    goals = [],
  } = useLoaderData<typeof loader>();
  const profile = useSavedProfile();
  // The quick balance update posts to this route's own action, as the Edit dialog does.
  const balanceFetcher = useFetcher();
  const balanceOutcome = useFetcherOutcome(balanceFetcher);
  const { formatCurrency } = useFormatCurrency();
  const closeFetcher = useFetcher();
  const closeOutcome = useFetcherOutcome(closeFetcher);
  const closedOn = account && isClosedAccount(account) ? String(account.closedOn) : null;
  // The button pressed goes when the account closes or reopens, so focus moves to what is next: the
  // way back, or the balance to fill in. Only after the person's own press, on the same account,
  // and once the save has settled (until then the new button is still busy and takes no focus).
  const pressed = useRef<{ id: string; closedOn: string | null } | null>(null);
  const [closeSaid, setCloseSaid] = useState("");
  useEffect(() => {
    const press = pressed.current;
    if (!press || closeOutcome.pending) {
      return;
    }
    if (press.id !== account?.id) {
      pressed.current = null;
      return;
    }
    if (press.closedOn === closedOn) {
      return;
    }
    pressed.current = null;
    setCloseSaid(closedOn ? CLOSE_ACCOUNT.closedDone : CLOSE_ACCOUNT.reopenedDone);
    const next = document.getElementById(closedOn ? "account-reopen" : "quick-balance-open");
    if (next) {
      focusWithoutJump(next);
    }
  }, [closedOn, account?.id, closeOutcome.pending]);
  const goalFetcher = useFetcher();
  const goalOutcome = useFetcherOutcome(goalFetcher);
  const submitGoal = (fields: Record<string, string | undefined>) => {
    goalOutcome.begin();
    void goalFetcher.submit(definedFields(fields), { method: "POST" });
  };
  // The paid-off-by month saves on its own fetcher, so its saved line and errors never show in
  // the older goals' section below it, nor theirs in it.
  const payoffFetcher = useFetcher();
  const payoffSave = useFetcherOutcome(payoffFetcher);
  const submitPayoff = (fields: Record<string, string | undefined>) => {
    payoffSave.begin();
    void payoffFetcher.submit(definedFields(fields), { method: "POST" });
  };
  const roundPounds = (value: number) => formatCurrency(Math.round(value));
  // This account's goals against the savings total; the loader lists the user's accounts for a
  // savings account, and without the list (a failed read) only this account counts.
  const [goalToday] = useState(() => goalMonthOf(new Date()));
  const savingsGoals = useMemo(
    () =>
      selectSavingsGoals({
        accounts: accounts.length > 0 ? accounts : account ? [account] : [],
        details: [],
        goals,
        today: goalToday,
      }),
    [accounts, account, goals, goalToday],
  );

  // A card's, loan's or mortgage's paid-off-by month and what it takes (owner, 18 Dec 2026).
  // Older goals saved on a debt with an amount stay in the section below it.
  const takesPayoffGoal = canAccountTakePayoffGoal(account?.type);
  const payoffGoal = takesPayoffGoal
    ? (goals.find((g) => isPayoffGoal(g, account?.type)) ?? null)
    : null;
  const [payoffNow] = useState(() => new Date());
  const payoffOutcome = useMemo(
    () =>
      payoffGoal && account
        ? selectPayoffGoal({
            debt: payoffGoalDebtFromAccount(account),
            targetDate: payoffGoal.targetDate,
            now: payoffNow,
          })
        : null,
    [payoffGoal, account, payoffNow],
  );
  const otherGoals = payoffGoal ? goals.filter((g) => g.id !== payoffGoal.id) : goals;

  // The current month on the Europe/London clock, as the backend keys it (not the device's).
  const currentMonth = londonMonth();
  const [cy = 0, cm = 0] = currentMonth.split("-").map(Number);
  // The hero shows the saved balance, the same figure as the accounts list and net worth (D22).
  // After a future-dated import it shows the latest month up to now instead, so the figure and the
  // date line come from the same month (defect C(e)). The engine works both out (E12 S6).
  const { hero } = useMemo(
    // The loader returns this account's recorded months only.
    () =>
      selectAccountBalance(account ?? {}, (accountDetails ?? []) as Array<never>, currentMonth, {
        detailsAreThisAccounts: true,
      }),
    [account, accountDetails, currentMonth],
  );
  const latest = hero.month;
  const earliestRecord = hero.earliest;
  const current = hero.balance;

  const dateLine = balanceDateLine({ current: { month: cm, year: cy }, latest });

  if (!account) {
    return (
      <PageBody>
        <WayBack />
        <p className={notFound()}>{ACCOUNT_DETAIL_COPY.notFound}</p>
      </PageBody>
    );
  }

  const isLiability = isLiabilityType(account.type);
  const submitClosed = (intent: "close" | "reopen") => {
    pressed.current = { id: String(account.id ?? ""), closedOn };
    closeOutcome.begin();
    void closeFetcher.submit(
      { intent, accountId: String(account.id ?? ""), ...versionField(account) },
      { method: "POST" },
    );
  };
  // One control in two places: under the figure of a closed account, at the foot of an open one.
  const closeControl = (
    <CloseAccount
      accountName={account.name || ACCOUNT.titleFallback}
      closedOn={closedOn}
      error={closeOutcome.error}
      onClose={() => submitClosed("close")}
      onDismiss={closeOutcome.dismiss}
      onReopen={() => submitClosed("reopen")}
      status={closeOutcome.status}
    />
  );
  // The saved balance as the Edit dialog's field shows it: a debt as the positive amount owed.
  const savedShown =
    account.balance === undefined || account.balance === null
      ? null
      : isLiability
        ? Math.abs(Number(account.balance))
        : Number(account.balance);
  const subtype = account.accountSubtype;
  const typeLabel =
    (subtype && ACCOUNT_SUBTYPE_LABEL[subtype]) ||
    TYPE_LABEL[String(account.type ?? "")] ||
    account.type ||
    "Account";
  const owner = ownerPageFor(account.type);
  // Said quietly in the hero's subline, so no extra line sits between the hero and the chart.
  // Left out when the net worth choices could not be read (basis null): unknown is not "no".
  // A child's money is never counted, whatever the choices, so it says that instead.
  const notCounted =
    accountCategory(account) === "childSavings"
      ? ACCOUNT.childMoney
      : accountCounts(account, basis) === false
        ? NOT_COUNTED_TEXT
        : null;
  // The whole is formatted into the hero's subline, which HeroFigure sets in tabular-nums.
  // A joint account's hero is the user's share; its own page says the whole beside it (owner
  // decision 9 A), in whole pounds as the hero shows its figure. Null for an account held alone.
  const jointLine = describeJointShareOfWhole(
    {
      name: account.name,
      type: account.type,
      accountSubtype: account.accountSubtype,
      ownership: account.ownership,
      sharePercent: account.sharePercent,
    },
    isLiability ? "amount owed" : "balance",
    formatCurrency(hero.whole),
  );

  return (
    <PageBody>
      <WayBack />

      {/* One action, Edit, which holds the account's saved details and its deletion (R2-5). */}
      <PageHeader
        actions={
          closedOn ? undefined : (
            <AddEditAccountsDialogBtn
              listPage={listPage}
              account={{
                id: String(account.id ?? ""),
                name: account.name ?? "",
                type: account.type,
                accountSubtype: account.accountSubtype ?? null,
                balance:
                  account.balance === undefined || account.balance === null
                    ? undefined
                    : Number(account.balance),
                interestRate: account.interestRate ?? null,
                monthlyContribution: account.monthlyContribution ?? null,
                termMonths: account.termMonths ?? null,
                fixedRateEndDate: account.fixedRateEndDate ?? null,
                repaymentType: account.repaymentType ?? null,
                linkedAccountId: account.linkedAccountId ?? null,
                creditLimit: account.creditLimit ?? null,
                promoZeroPercentUntil: account.promoZeroPercentUntil ?? null,
                studentLoanPlan: account.studentLoanPlan ?? null,
                ownership: account.ownership === "joint" ? "joint" : "sole",
                sharePercent: account.sharePercent ?? null,
                childMoney: account.childMoney === true,
                isCurrent: account.isCurrent ?? null,
                ...versionField(account, "updatedAt"),
              }}
              accountId={String(account.id ?? "")}
              offersBuyToLet={offersBuyToLet(profile?.enabledPages, profile?.country)}
              partnerMode={Boolean(profile?.partnerMode)}
              isEditAccount
            />
          )
        }
        // The type, unless the name already says it ("Residential mortgage").
        description={typeSubtitle(account.name, typeLabel)}
        title={account.name ?? ACCOUNT.titleFallback}
      />

      <HeroFigure
        // A page of its own per account: moving to another account is not a change to this one.
        key={String(account.id ?? "")}
        saved
        label={isLiability ? ACCOUNT_DETAIL_COPY.owedLabel : ACCOUNT_DETAIL_COPY.balanceLabel}
        subline={
          closedOn ? undefined : (heroSentences(jointLine, dateLine, notCounted) ?? undefined)
        }
        value={current}
      />

      {/* A closed account takes no new figure or goal: it is read, or opened again. */}
      {closedOn ? (
        closeControl
      ) : (
        <>
          {/* A new figure without the Edit dialog (E38 S2): the header keeps its one action. */}
          <QuickBalanceUpdate
            accountName={account.name ?? "Account"}
            current={savedShown}
            error={balanceOutcome.error}
            hint={describeJointWholeValue(
              {
                type: account.type,
                ownership: account.ownership,
                sharePercent: account.sharePercent,
              },
              isLiability ? "amount owed" : "balance",
            )}
            isLiability={isLiability}
            onOpen={balanceOutcome.dismiss}
            onSave={(shown) => {
              // Stored as minus the amount owed for a debt, as the Edit dialog sends it.
              const stored = isLiability ? (shown === 0 ? 0 : -Math.abs(shown)) : shown;
              balanceOutcome.begin();
              void balanceFetcher.submit(
                {
                  intent: "update",
                  accountId: String(account.id ?? ""),
                  ...versionField(account),
                  balance: String(stored),
                },
                { method: "POST" },
              );
            }}
            status={balanceOutcome.status}
          />

          {canAccountTakeNewGoal(account.type) ? (
            <SavingsGoals
              accounts={[{ id: String(account.id ?? ""), name: account.name || "Savings account" }]}
              error={goalOutcome.error}
              figures={savingsGoals}
              onCreate={(values) => submitGoal(goalCreateFields(values))}
              onOpen={goalOutcome.dismiss}
              onRemove={(goal) => submitGoal({ intent: "delete-goal", goalId: goal.id })}
              onUpdate={(goal, values) => submitGoal(goalChangeFields(goal, values))}
              pounds={roundPounds}
              records={goals}
              showAccount={false}
              status={goalOutcome.status}
            />
          ) : (
            <>
              {takesPayoffGoal ? (
                <PayoffGoal
                  error={payoffSave.error}
                  goal={payoffGoal}
                  note={account.type === "Mortgage" ? PAYOFF_GOAL_MORTGAGE_NOTE : null}
                  onChange={(goal, targetDate) =>
                    submitPayoff(
                      goalChangeFields(goal, { label: goal.label, targetAmount: null, targetDate }),
                    )
                  }
                  onOpen={payoffSave.dismiss}
                  onRemove={(goal) => submitPayoff({ intent: "delete-goal", goalId: goal.id })}
                  onSet={(targetDate) =>
                    submitPayoff(
                      goalCreateFields({
                        accountId: String(account.id ?? ""),
                        label: null,
                        targetAmount: null,
                        targetDate,
                      }),
                    )
                  }
                  outcome={payoffOutcome}
                  pounds={roundPounds}
                  status={payoffSave.status}
                  today={goalToday}
                />
              ) : null}
              <AccountGoalSection
                currentBalance={current}
                earliestRecord={earliestRecord}
                error={goalOutcome.error}
                goals={otherGoals}
                isLiability={isLiability}
                onOpen={goalOutcome.dismiss}
                onRemove={(goal) => submitGoal({ intent: "delete-goal", goalId: goal.id })}
                onSave={(goal, values) => submitGoal(goalChangeFields(goal, values))}
                status={goalOutcome.status}
              />
            </>
          )}
        </>
      )}

      <AccountDetails />

      {owner && !closedOn ? (
        <Button asChild className={ownerLink()} size="sm" variant="link">
          <Link data-testid="account-owner-link" id="account-owner-link" to={owner.to}>
            {owner.label}
          </Link>
        </Button>
      ) : null}

      {closedOn || account.connectionId ? null : closeControl}
      <LiveRegion announceInitial message={closeSaid} visuallyHidden />
    </PageBody>
  );
};

export default AccountDetailContainer;
