/**
 * The one query key factory (plan section 4.5). Every key starts with `flump`, so sign-out can drop
 * the whole cache in one call, and each `/v1` read has one key, so a write invalidates exactly what
 * it changed.
 */
const all = ["flump"] as const;

export const queryKeys = {
  all,
  accounts: () => [...all, "accounts"] as const,
  accountDetails: () => [...all, "account-details"] as const,
  userProfile: () => [...all, "user-profile"] as const,
  /** The rollout flags (`GET /features`). In the offline cache as an optional read. */
  features: () => [...all, "features"] as const,
  /** Not in offline cache: resolved on demand by SettingsSecurity only. */
  userEmail: () => [...all, "user-email"] as const,
  /** Outside `all`, whose answers can be read again and saved offline: this one is only remembered. */
  emailChangeSentTo: () => ["email-change-sent-to"] as const,
  /** Outside `all`, and only remembered: the tour has been opened since this person signed in. */
  tourOpened: () => ["tour-opened"] as const,
  aiSetUpVisit: (page: string) => ["ai-set-up-visit", page] as const,
  checkIns: () => [...all, "snapshots", "check-ins"] as const,
  budgetEntries: () => [...all, "budget-entries"] as const,
  /** Not in the offline cache (S13 decision 5): Self Assessment shows `Offline` instead. */
  taxRecords: () => [...all, "tax-records"] as const,
  /**
   * The saved retirement plan (S21). In the offline cache as an optional read (ruling 1): only the
   * Retirement page needs it, so a phone without it still restores the other reads.
   */
  retirementPlan: () => [...all, "retirement-plan"] as const,
  savedPlans: () => [...all, "saved-plans"] as const,
  /** Not in the offline cache (S23 ruling 6): client details stay off the device. */
  invoicingSettings: () => [...all, "invoicing", "settings"] as const,
  /** Not in the offline cache (S23 ruling 6): client details stay off the device. */
  workLogs: () => [...all, "work-logs"] as const,
  /** Not in the offline cache (S23 ruling 6): client details stay off the device. */
  invoices: () => [...all, "invoices"] as const,
  /** Not in the offline cache: the hours log is read and changed online only. */
  payHours: () => [...all, "pay-hours"] as const,
  /** Not in the offline cache: past pay is read and changed online only. Read again with each version of the profile. */
  payHistory: (profileVersion: string | null) => [...all, "pay-history", profileVersion] as const,
  /** Every version of it. */
  payHistories: () => [...all, "pay-history"] as const,
  /** Not in the offline cache: the work timer is read, started and stopped online only. */
  workTimer: () => [...all, "work-timer"] as const,
  /**
   * Flump Plus status (`GET /me/entitlements`). Not in the offline cache: read online, and again
   * after a store purchase or restore.
   */
  entitlements: () => [...all, "me", "entitlements"] as const,
  /** Not in the offline cache: the caller's side of a plan for two is read and changed online only. */
  plusSharing: () => [...all, "plus-sharing"] as const,
  /** Not in the offline cache: who can look holds other people's email addresses. */
  viewAccess: () => [...all, "view-access"] as const,
  /** Not in the offline cache: the email reminder choice is read and changed online only. */
  checkInReminders: () => [...all, "check-in-reminders"] as const,
  /** Not in the offline cache: the news email choice is read and changed online only. */
  newsEmails: () => [...all, "news-emails"] as const,
  /** Not in the offline cache: goal labels are names the backend encrypts. */
  accountGoals: () => [...all, "account-goals"] as const,
  /**
   * The household probe (`GET /household`, E34 C7). Not in the offline cache: online only, and
   * offline the Me / Household switch does not show.
   */
  household: () => [...all, "household"] as const,
  /**
   * Retirement for two (`GET /household/retirement`). Not in the offline cache: the other member's
   * figures must not sit on the phone.
   */
  householdRetirement: () => [...all, "household", "retirement"] as const,
  /**
   * Whose saved income is higher in the household (`GET /household/child-benefit-charge`). Not in
   * the offline cache: it says something about the other member's income.
   */
  householdHigherIncome: () => [...all, "household", "child-benefit-charge"] as const,
  /**
   * The shared budget (`GET /household/budget`, E34 C5). Not in the offline cache: the other
   * member's shared costs must not sit on the phone.
   */
  householdBudget: () => [...all, "household", "budget"] as const,
  /**
   * The joint accounts the other member shares and the person's own matches
   * (`GET /household/check-in`, E34 C5). Not in the offline cache, as above.
   */
  householdCheckIn: () => [...all, "household", "check-in"] as const,
  /**
   * Every Split costs read, for one invalidation after a change. In the sealed offline cache as
   * optional reads, so a cost can be added with no signal.
   */
  splitCosts: () => [...all, "split-costs"] as const,
  /** The person's groups (`GET /split-groups`). */
  splitGroups: () => [...all, "split-costs", "groups"] as const,
  /** One group with its activity. */
  splitGroup: (id: string) => [...all, "split-costs", "group", id] as const,
  /** A group's share link. Not in the offline cache: whoever has the link can look at the group. */
  splitGroupLink: (id: string) => [...all, "split-costs", "link", id] as const,
  /**
   * The group a share link shows, by when the link was opened: the key never holds the secret. Not
   * in the offline cache, so somebody with no account leaves nothing of the group on the phone.
   */
  sharedGroup: (openedAt: number) => [...all, "split-costs", "shared", openedAt] as const,
  /** The areas open to everyone, read with nobody signed in. */
  publicFeatures: () => [...all, "public-features"] as const,
  /**
   * A day's exchange rates, the same for everyone. Not in the offline cache: with no signal a cost
   * starts from the rate last used in its group.
   */
  exchangeRates: (day: string) => [...all, "exchange-rates", day] as const,
  /** The company and what it pays for (`GET /business`). Not in the offline cache. */
  business: () => [...all, "business"] as const,
  /** Every import read, for one invalidation after a commit or an undo. Not in the offline cache. */
  imports: () => [...all, "imports"] as const,
  /** The person's imports, newest first (`GET /imports`, every page). */
  importList: () => [...all, "imports", "list"] as const,
  /** One import with its first dry run and the accounts it can map to, as web's review loader. */
  importReview: (id: string) => [...all, "imports", "review", id] as const,
};
