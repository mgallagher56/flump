/**
 * Connect AI copy (E12 S16, plan 9.10j), copied from web's `McpConnectionCard.tsx` and
 * `SecurityTab.tsx` so both platforms say the same. Web's `connectAiCopyParity.test.tsx` pins
 * every shared line to web's own.
 */
import { formatDate } from "@flump/format";

const countFormat = new Intl.NumberFormat("en-GB");

/** Safe error strings matching web's `McpConnectionCard.tsx` (never raw server messages). */
export const TOKENS_UNAVAILABLE = "Connection tokens are not available for your account yet.";
export const CREATE_FAILED = "The token could not be created. Try again in a moment.";
export const REVOKE_FAILED = "The token could not be disconnected. Try again in a moment.";
export const RATE_LIMITED = "Too many tokens created recently. Try again later.";
export const EXPORT_FAILED = "The summary could not be loaded. Try again in a moment.";

export const TOKEN_EXPIRY_DAYS = [7, 30, 90, 365] as const;

export const TOKEN_EXPIRY_OPTIONS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days (default)" },
  { value: "365", label: "1 year" },
] as const;

export const AI_CONNECTIONS = {
  /** Kept while web's `connectAiCopyParity` test pins it; mobile's heading is `heading`. */
  title: "AI connections (preview)",
  /** Same name as the More tile, dropping "(preview)". */
  heading: "Connect AI",
  description: "Create a token to let an AI assistant read the figures you have saved in Flump.",
  facts: [
    "Flump calculates the figures it sends to the assistant.",
    "Bank and provider names are always replaced with generic labels.",
    "Flump has no feature to make payments.",
    "Each connection can make up to 60 requests a minute.",
  ] as const,
  createTrigger: "Create token",
  tokenListLabel: "Connection tokens",
  loading: "Loading AI connections",
  loadErrorHeading: "We could not load AI connections",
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

export const TOKEN_ROW = {
  active: "Active",
  disconnected: "Disconnected",
  expired: "Expired",
  namesHidden: "Names hidden",
  namesShown: "Names shown",
  canPrepareImports: "Can propose changes",
  notUsedYet: "Not used yet",
  disconnect: "Disconnect",
  disconnectLabel: (name: string) => `Disconnect ${name}`,
  lastUsed: (isoDate: string) => `Last used ${formatDate(isoDate)}`,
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
  openLabel: "Hide how to connect",
  steps: [
    "Create a token above and copy it. It is shown only once.",
    "In your AI assistant, add Flump as a custom connector (an MCP server) at the address below.",
    "Paste the token when the assistant asks for one.",
    "Ask about the figures you have saved. You can disconnect it here at any time.",
  ] as const,
  copyAddress: "Copy",
  copyAddressLabel: "Copy the server address",
  addressCopiedToast: "Address copied",
  guideLink: "AI connections on the Flump website",
} as const;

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
  anonymizeLabel: "Hide bank and provider names in the summary",
  copySummary: "Copy summary",
  copied: "Copied",
  copiedToast: "Summary copied",
  downloadsOnWebsite: "Downloadable Markdown and JSON files are on the Flump website.",
} as const;
