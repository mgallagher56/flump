export const PLANS_PHONE = {
  loading: "Loading your plans",
  loadingDates: "Loading your dates",
  loadErrorHeading: "We could not load your plans",
  open: "Open",
  openName: (name: string) => `Open ${name}`,
  more: "Rename, copy or delete",
  moreFor: (name: string) => `Rename, copy or delete ${name}`,
  gone: "This plan is no longer in Flump",
  goneDetail: "It may have been deleted on another device.",
  saveFailed: "We could not save this plan. What you typed is still here. Try again.",
  deletedElsewhere:
    "This plan was deleted on another device. Save it again to keep what is here as a new plan.",
  deleteFailed: "We could not delete this plan. Try again.",
  leftPlan:
    "This change has already left the plan, so nothing was saved to your budget. Go back to the plan to see it as it is now.",
} as const;
