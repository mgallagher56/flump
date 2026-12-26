/**
 * The Connect AI words (E12 S16), read by web's Connect AI settings tab (`McpConnectionCard`,
 * `McpConnectedAppsCard`, `AiDataAccessCard`, `ConnectAiTab`) and the phone's Connect AI screen,
 * so one edit here changes both. Words only one app shows say "Web." or "Phone." on their line.
 */
import { formatImportDate } from "@flump/finance-engine/imports";
import { formatDate } from "@flump/format";

const countFormat = new Intl.NumberFormat("en-GB");

/** Safe error strings (never raw server messages). */
export const TOKENS_UNAVAILABLE = "Connection tokens are not available for your account yet.";
export const REVOKE_FAILED = "The token could not be disconnected. Try again in a moment.";
export const EXPORT_FAILED = "The summary could not be loaded. Try again in a moment.";
/** Nothing shared with AI yet: beside the summary export, and for the server's 409. */
export const EXPORT_NEEDS_DATA =
  "Turn on at least one item in What AI can use before you export a summary.";
/** The link up to What AI can use. */
export const GO_TO_DATA_ACCESS = "Go to What AI can use";

/**
 * What AI can use (owner, 20 Dec 2026). Each data set's name and line come from
 * `@flump/api-contract` (AI_DATA_SET_NAME and aiDataSetDescription), so they are the same on
 * both by construction.
 */
export const AI_DATA_ACCESS = {
  title: "What AI can use",
  description: "One switch for all AI access. Nothing is shared until you turn it on.",
  /** The one switch (owner, 24 Dec 2026): on shares every set offered, off shares none. */
  allLabel: "Let AI use my Flump data",
  allHintOff: (names: ReadonlyArray<string>) =>
    `Turning it on shares: ${names.join(", ")}. Names and details stay hidden. You can choose what is shared at any time.`,
  /** In place of `allHintOff` while any set is on. */
  allHintOn: (names: ReadonlyArray<string>, showsDetails: boolean) =>
    `AI can use: ${names.join(", ")}. Names and details are ${showsDetails ? "shown" : "hidden"}.`,
  /** Opens the detail: one switch per set, and names and details. */
  choose: "Choose what AI can use",
  chooseDescription: "Each change saves as you make it.",
  chooseDone: "Done",
  dataSetsLabel: "Data AI can read",
  detailsLabel: "Show names and details",
  detailsHint:
    "Off by default. While it is off, AI sees generic labels in place of names and your own descriptions.",
  saved: "Saved",
  saveFailed: "Your choices could not be saved. Try again in a moment.",
  conflict: "These settings changed somewhere else. Reload to see them.",
  reload: "Reload",
  loading: "Loading what AI can use",
  loadFailed: "We could not load what AI can use. Try again in a moment.",
  tryAgain: "Try again",
  dialogTitle: "Show names and details to AI?",
  dialogShares:
    "AI will see account and provider names, budget and record names, work descriptions, client names and what each savings goal is for.",
  dialogNever: "This never shares client email or postal addresses, your notes or your receipts.",
  dialogConfirm: "Show names and details",
  dialogCancel: "Keep them hidden",
} as const;

export const AI_CONNECTIONS = {
  /** Phone. The screen's heading: the same name as the Settings entry. */
  heading: "Connect AI",
  facts: [
    "Flump calculates the figures it sends to the assistant.",
    "Names and details stay hidden unless you turn on Show names and details.",
    "Flump has no feature to make payments.",
    "Each connection can make up to 60 requests a minute.",
  ] as const,
  /** Phone. */
  loading: "Loading Connect AI",
  /** Phone. */
  loadErrorHeading: "We could not load Connect AI",
  clipboardFailed: "Could not copy to the clipboard on this device.",
} as const;

/**
 * Tokens made before 24 December 2026, when the owner took creating one out of Flump: AI apps
 * connect by signing in. Shown only to a person who still has one, so it can be disconnected.
 */
export const SAVED_TOKENS = {
  title: "Connection tokens",
  description:
    "Tokens you made earlier. Each one works until it expires or you disconnect it. New AI apps connect by signing in.",
  listLabel: "Connection tokens",
  /** Web. */
  loadFailed: "We could not check for connection tokens. Try again in a moment.",
} as const;

/** With the date already written: web writes it in its own format. */
const lastUsedOn = (date: string) => `Last used ${date}`;

export const TOKEN_ROW = {
  active: "Active",
  disconnected: "Disconnected",
  expired: "Expired",
  canPrepareImports: "Can propose changes",
  notUsedYet: "Not used yet",
  disconnect: "Disconnect",
  disconnectLabel: (name: string) => `Disconnect ${name}`,
  lastUsedOn,
  /** Phone. */
  lastUsed: (isoDate: string) => lastUsedOn(formatDate(isoDate)),
  requestCount: (n: number) => `${countFormat.format(n)} ${n === 1 ? "request" : "requests"}`,
} as const;

export const REVOKE_DIALOG = {
  title: (name: string) => `Disconnect ${name}?`,
  fallbackTitle: "Disconnect this token?",
  message: "The assistant using this token loses access straight away. This cannot be undone.",
  confirm: "Disconnect",
  disconnectedToast: "Token disconnected",
} as const;

/**
 * Connected apps (21 Dec 2026): AI apps connected by signing in with Flump, each approved here
 * first. Never mentions what an app may read beyond the data sets the person shares.
 */
export const CONNECTED_APPS = {
  title: "Connected apps",
  description:
    "AI apps you connected by signing in with Flump. Each one reads nothing until you approve it here.",
  listLabel: "Connected apps",
  empty:
    "No apps connected yet. Once you sign in to Flump from your AI app, it shows here for you to approve.",
  unnamed: "Unnamed AI app",
  pending: "Waiting for approval",
  approved: "Approved",
  revoked: "Disconnected",
  firstConnected: "First connected",
  lastUsed: "Last used",
  notUsedYet: "Not used yet",
  loadFailed: "We could not load your connected apps. Try again in a moment.",
  tryAgain: "Try again",
  approve: "Approve",
  disconnect: "Disconnect",
  approveConfirm: "Approve",
  approveMessage:
    'It can then read the data sets you share under "What AI can use" and propose changes to them. Nothing it proposes is saved until you review and save it in Flump. You can disconnect it here at any time.',
  /** In place of `approveMessage` once the shared data sets are known. */
  approveReads: (names: ReadonlyArray<string>) =>
    `It can then read what you share under "What AI can use": ${names.join(", ")}. It can also propose changes, and nothing it proposes is saved until you review and save it in Flump. You can disconnect it here at any time.`,
  /** After either, while Show names and details is on. */
  approveDetails: "It will also see names and details.",
  approvedToast: "App approved",
  disconnectMessage:
    "It loses access straight away. To use it again, sign in to Flump again from the AI app, then approve it here.",
  disconnectedToast: "App disconnected",
  needsData: "Turn on at least one item in What AI can use before you approve an app.",
  approveFailed: "The app could not be approved. Try again in a moment.",
  disconnectFailed: "The app could not be disconnected. Try again in a moment.",
} as const;

/** An app's name as shown: its own name or host, else a fixed label. */
export const connectedAppName = (clientName: string | null): string =>
  clientName ?? CONNECTED_APPS.unnamed;

/** The approve step's words: what the app could read as things stand, and what it can propose. */
export const approveAppMessage = (
  sharedNames: ReadonlyArray<string> = [],
  sharesDetails = false,
): string =>
  [
    sharedNames.length > 0
      ? CONNECTED_APPS.approveReads(sharedNames)
      : CONNECTED_APPS.approveMessage,
    ...(sharesDetails ? [CONNECTED_APPS.approveDetails] : []),
  ].join(" ");

/**
 * While an AI app waits for approval: someone signed in to this account from it, and it can read
 * nothing until it is approved. Home links to Connect AI, which heads its page with the request.
 */
export const WAITING_APP = {
  heading: "AI app waiting for approval",
  one: (name: string) => `${name} is waiting for your approval. It can read nothing until then.`,
  many: (count: number) =>
    `${countFormat.format(count)} AI apps are waiting for your approval. They can read nothing until then.`,
  action: "Review in Connect AI",
  /**
   * Connect AI only. Anyone can send a sign-in link from their own AI app, and it carries the same
   * name, so only the person knows whether they started it.
   */
  check:
    "Approve it only if you have just connected it yourself. If not, disconnect it under Connected apps below.",
  /** Connect AI, when several wait: down to the list, where each has its own Approve. */
  seeAll: "See the apps waiting",
} as const;

export const APPROVE_SIGN_IN = {
  pageTitle: "Connect an AI app | Flump",
  title: (name: string | null): string => `Connect ${name ?? "an AI app"} to Flump?`,
  signedInAs: (email: string): string => `You are signed in as ${email}.`,
  checkTitle: "Did you start this yourself?",
  check:
    "Approve only if you have just started connecting Flump in your own AI app. If a link somebody sent you opened this page, press Cancel.",
  unnamed: "We cannot check this app's name.",
  canTitle: "What it will be able to do",
  reads: (names: ReadonlyArray<string>): string =>
    `Read what you share with AI: ${names.join(", ")}.`,
  details: "See names and details.",
  proposes: "Propose changes. Nothing is saved until you review and save it in Flump.",
  replaces: "Approving ends any earlier connection of this app.",
  stop: "You can disconnect it at any time in Settings, under Connect AI.",
  next: "Next, our sign-in service WorkOS asks you to allow the app. It shows a made-up address in place of yours, which is how it should look.",
  approve: "Approve",
  cancel: "Cancel",
  toPlus: "See Flump Plus",
  toConnectAi: "Go to Connect AI",
  tryAgain: "Try again",
} as const;

/** Why the app was not approved, with what to do next. */
export const APPROVE_SIGN_IN_PROBLEM = {
  ended: {
    title: "This sign-in has ended",
    description: "Go back to your AI app and connect Flump again from there.",
  },
  cancelled: {
    title: "You did not approve this sign-in",
    description:
      "You can close this page. Connect AI lists the apps that are connected already, and you can disconnect them there.",
  },
  needsData: {
    title: "Choose what AI can use first",
    description:
      "Nothing is shared with AI yet. Turn on at least one item in What AI can use, then connect Flump again from your AI app.",
  },
  needsPlus: {
    title: "Connect AI is part of Flump Plus",
    description:
      "Nothing was connected. Once you have Flump Plus, connect Flump again from your AI app.",
  },
  notAllowed: {
    title: "This app cannot connect to Flump",
    description: "Nothing was connected. Connect AI lists the apps that work with Flump.",
  },
  busy: {
    title: "We could not connect this app",
    description:
      "You have tried a few times in a short while. Wait an hour, then connect Flump again from your AI app.",
  },
  unavailable: {
    title: "We could not connect this app",
    description: "Nothing was approved. Try again in a few minutes.",
  },
  signInAgain: {
    title: "Sign in again to approve this app",
    description:
      "To keep your account safe, approving an app needs a sign-in from the last 15 minutes. Nothing was approved. Sign in again and you will come back to this question.",
  },
} as const;
export type ApproveSignInProblem = keyof typeof APPROVE_SIGN_IN_PROBLEM;

/** The confirm titles: the action and the app's name. */
export const connectedAppApproveTitle = (name: string) => `Approve ${name}?`;
export const connectedAppDisconnectTitle = (name: string) => `Disconnect ${name}?`;

/** The London calendar day of a moment, "21 Dec 2026", as Connected apps shows it. */
export const formatConnectedAppTime = (iso: string) => formatImportDate(iso);

export const IMPORTS_SECTION = {
  title: "Imports",
  description:
    "Balances and changes proposed through a connection wait in Imports until you review and save them.",
  action: "Review imports",
} as const;

export const CONTEXT_PACK = {
  title: "Export a summary for an AI assistant",
  description:
    "Copy a summary of your figures and paste it into any AI assistant. You do not need to connect one.",
  /** Offered only while names and details are on; it can only hide more. */
  anonymizeLabel: "Hide names and details in the summary",
  copySummary: "Copy summary",
  copied: "Copied",
  copiedToast: "Summary copied",
  /** Phone. */
  downloadsOnWebsite: "Downloadable Markdown and JSON files are on the Flump website.",
} as const;
