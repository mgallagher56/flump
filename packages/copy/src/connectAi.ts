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
export const CREATE_FAILED = "The token could not be created. Try again in a moment.";
export const REVOKE_FAILED = "The token could not be disconnected. Try again in a moment.";
export const RATE_LIMITED = "Too many tokens created recently. Try again later.";
export const EXPORT_FAILED = "The summary could not be loaded. Try again in a moment.";
/** Nothing shared with AI yet: in place of Create token, and for the server's 409. */
export const DATA_ACCESS_REQUIRED =
  "Turn on at least one item in What AI can use before you create a token.";
/** The same for the summary, which also needs a shared data set. */
export const EXPORT_NEEDS_DATA =
  "Turn on at least one item in What AI can use before you export a summary.";
/** The link from either line up to What AI can use. */
export const GO_TO_DATA_ACCESS = "Go to What AI can use";

/**
 * What AI can use (owner, 20 Dec 2026). Each data set's name and line come from
 * `@flump/api-contract` (AI_DATA_SET_NAME and aiDataSetDescription), so they are the same on
 * both by construction.
 */
export const AI_DATA_ACCESS = {
  title: "What AI can use",
  description: "Choose what an AI assistant can read. Nothing is shared until you turn it on.",
  /** In place of `description` once any data is on. */
  descriptionSharing: "An AI assistant you connect can read what is on here.",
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

export const TOKEN_EXPIRY_DAYS = [7, 30, 90, 365] as const;

export const TOKEN_EXPIRY_OPTIONS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days (default)" },
  { value: "365", label: "1 year" },
] as const;

export const AI_CONNECTIONS = {
  /** The token section's heading. */
  title: "Connect AI",
  /** Phone. The screen's heading: the same name as the Settings entry. */
  heading: "Connect AI",
  description: "Create a token to let an AI assistant read the figures you have saved in Flump.",
  facts: [
    "Flump calculates the figures it sends to the assistant.",
    "Names and details stay hidden unless you turn on Show names and details.",
    "Flump has no feature to make payments.",
    "Each connection can make up to 60 requests a minute.",
  ] as const,
  createTrigger: "Create token",
  tokenListLabel: "Connection tokens",
  /** Phone. */
  loading: "Loading Connect AI",
  /** Phone. */
  loadErrorHeading: "We could not load Connect AI",
  /** Phone. */
  clipboardFailed: "Could not copy to the clipboard on this device.",
} as const;

export const TOKEN_FORM = {
  nameLabel: "Connection name",
  defaultName: "Claude Desktop",
  nameHint: "For example, Claude Desktop",
  expiryLabel: "Token expires after",
  stagingLabel: "Let this connection propose changes for you to review",
  stagingHint:
    "The assistant can propose adding, changing and deleting your records. Nothing is saved until you review the changes and save them in Flump. You confirm any delete yourself. Off by default.",
  cancel: "Cancel",
  submit: "Create token",
} as const;

export const TOKEN_BANNER = {
  title: "Token created",
  body: "Copy it now. It will not be shown again.",
  copy: "Copy",
  copied: "Copied",
  copiedToast: "Token copied",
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

export const HOW_TO_CONNECT = {
  title: "How to connect",
  /** Phone. */
  openLabel: "Hide how to connect",
  steps: [
    "Claude or ChatGPT: add Flump as a connector at the address below and sign in.",
    "Then approve the app under Connected apps. It reads nothing until you do.",
    "Other AI apps: create a token above and copy it. It is shown only once.",
    "Add Flump as a custom connector (an MCP server) at the address below, and paste the token when asked.",
    "Ask about the figures you have saved. You can disconnect it here at any time.",
  ] as const,
  copyAddress: "Copy",
  copyAddressLabel: "Copy the server address",
  addressCopiedToast: "Address copied",
  guideLink: "Connect AI on the Flump website",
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
  empty: "No apps connected yet.",
  unnamed: "Unnamed AI app",
  pending: "Waiting for approval",
  approved: "Approved",
  revoked: "Disconnected",
  firstConnected: "First connected",
  lastUsed: "Last used",
  notUsedYet: "Not used yet",
  approve: "Approve",
  disconnect: "Disconnect",
  proposalsLabel: "Let this app propose changes for you to review",
  approveConfirm: "Approve",
  approveMessage:
    'It can then read the data sets you share under "What AI can use". You can disconnect it here at any time.',
  approvedToast: "App approved",
  disconnectMessage:
    "It loses access straight away. If it connects again, it waits for your approval here.",
  disconnectedToast: "App disconnected",
  needsData: "Turn on at least one item in What AI can use before you approve an app.",
  approveFailed: "The app could not be approved. Try again in a moment.",
  disconnectFailed: "The app could not be disconnected. Try again in a moment.",
  updateFailed: "The change could not be saved. Try again in a moment.",
  changedElsewhere: "This app was changed somewhere else. The list has been refreshed.",
} as const;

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
    "Copy a summary of your figures to paste into any AI assistant, without connecting one.",
  /** Offered only while names and details are on; it can only hide more. */
  anonymizeLabel: "Hide names and details in the summary",
  copySummary: "Copy summary",
  copied: "Copied",
  copiedToast: "Summary copied",
  /** Phone. */
  downloadsOnWebsite: "Downloadable Markdown and JSON files are on the Flump website.",
} as const;
