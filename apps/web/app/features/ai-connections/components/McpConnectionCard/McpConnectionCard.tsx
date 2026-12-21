import { Bot, ClipboardCopy, Copy, Download, KeyRound } from "@flump/icons/web";
import {
  Button,
  Card,
  CollapsibleDrawer,
  ConfirmDialog,
  controlProps,
  FormActions,
  FormField,
  Icon,
  InlineAlert,
  PageSection,
  Select,
  StatusBadge,
  Switch,
  TextInput,
  useOptionalToast,
  VisuallyHidden,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { Check } from "lucide-react";
import { useCallback, useState } from "react";
import type { FC } from "react";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import type { PlusPromptKind } from "~/features/plus/plusCopy";
import { PlusPromptError } from "~/features/plus/plusPrompt";
import { sectionCard, statusText, tabStack } from "~/features/settings/settings.styles";
import { AI_DATA_ACCESS_ANCHOR } from "../AiDataAccessCard/AiDataAccessCard";
import {
  actionRow,
  factList,
  formGrid,
  formStack,
  serverRow,
  setupLink,
  setupNote,
  setupSteps,
  tokenCell,
  tokenLabel,
  tokenList,
  tokenPrefix,
  tokenRow,
  tokenValue,
} from "./McpConnectionCard.styles";

const TOKEN_EXPIRY_DAYS = [7, 30, 90, 365] as const;

export const TOKENS_UNAVAILABLE = "Connection tokens are not available for your account yet.";
export const CREATE_FAILED = "The token could not be created. Try again in a moment.";
export const REVOKE_FAILED = "The token could not be disconnected. Try again in a moment.";
export const RATE_LIMITED = "Too many tokens created recently. Try again later.";
export const EXPORT_FAILED = "The summary could not be loaded. Try again in a moment.";
/**
 * Nothing is shared with AI yet (owner, 20 Dec 2026): no token can be made until at least one
 * data set is on. Shown in place of Create token, and for the server's 409
 * `ai_data_access_required`.
 */
export const DATA_ACCESS_REQUIRED =
  "Turn on at least one item in What AI can use before you create a token.";
/** The same for the summary export, which also needs a shared data set. */
export const EXPORT_NEEDS_DATA =
  "Turn on at least one item in What AI can use before you export a summary.";
/** The link from either line to the What AI can use section. */
export const GO_TO_DATA_ACCESS = "Go to What AI can use";
/** One fact about every connection: names follow the person's own setting. */
const NAMES_FACT = "Names and details stay hidden unless you turn on Show names and details.";
/** The summary switch, offered only while names and details are on; it can only hide more. */
const SUMMARY_HIDE_LABEL = "Hide names and details in the summary";
/** The only messages the card shows; anything else falls back to a fixed line. */
const SAFE_MESSAGES = new Set([
  TOKENS_UNAVAILABLE,
  CREATE_FAILED,
  REVOKE_FAILED,
  RATE_LIMITED,
  DATA_ACCESS_REQUIRED,
]);

/** The opt-in write scope: proposes changes for the user to review and save, never saves. */
export const STAGE_SCOPE = "write:stage";
export const STAGING_TOGGLE_LABEL = "Let this connection propose changes for you to review";
export const STAGING_TOGGLE_HINT =
  "The assistant can propose adding, changing and deleting your records. Nothing is saved until you review the changes and save them in Flump. You confirm any delete yourself. Off by default.";
const EXPIRY_OPTIONS = TOKEN_EXPIRY_DAYS.map((d) => ({
  value: String(d),
  label: { 7: "7 days", 30: "30 days", 90: "90 days (default)", 365: "1 year" }[d],
}));

/** Facts about every connection, said once (RESCORE Settings 3). */
const REQUESTS_PER_MINUTE = 60;
const countFormat = new Intl.NumberFormat("en-GB");
const pluralRules = new Intl.PluralRules("en-GB");
const requestCount = (n: number) =>
  `${countFormat.format(n)} ${pluralRules.select(n) === "one" ? "request" : "requests"}`;

export interface McpTokenItem {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: Array<string>;
  anonymizeInstitutions: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  totalToolCalls: number;
  createdAt: string;
  isRevoked: boolean;
  isExpired: boolean;
}

export interface CreatedTokenResult {
  id: string;
  name: string;
  rawToken: string;
  tokenPrefix: string;
  scopes: Array<string>;
  anonymizeInstitutions: boolean;
  expiresAt: string | null;
}

/** A context pack as exported: the pack is only serialised to JSON, so its shape is not read. */
interface ContextPackExport {
  pack: unknown;
  markdown: string;
}

export interface McpConnectionCardProps {
  initialTokens?: Array<McpTokenItem>;
  /** `allowStaging` asks for the opt-in `write:stage` scope (off unless the user turns it on). */
  onGenerateToken?: (
    name: string,
    expiryDays: number,
    allowStaging: boolean,
  ) => Promise<CreatedTokenResult>;
  onRevokeToken?: (tokenId: string) => Promise<void>;
  onFetchContextPack?: (anonymize: boolean) => Promise<ContextPackExport>;
  /** The marketing page that explains Connect AI in full; the steps link to it. */
  guideUrl?: string;
  /** The address an AI assistant connects to, shown with a Copy button in the steps. */
  serverUrl?: string;
  /**
   * Whether at least one data set is shared with AI. False holds back Create token and the summary
   * export with a line pointing at What AI can use; undefined (not known yet) leaves it to the
   * server, which refuses with 409 `ai_data_access_required`.
   */
  sharesData?: boolean;
  /**
   * Whether names and details are shown to AI. Only then does the summary offer a switch, which
   * starts on (hidden) and can only hide more.
   */
  showPersonalDetails?: boolean;
  className?: string;
}

/** The in-place setup steps (owner ruling: the preview never ships without guidance). */
export const HOW_TO_CONNECT_TITLE = "How to connect";
export const HOW_TO_CONNECT_STEPS = [
  "Claude or ChatGPT: add Flump as a connector at the address below and sign in.",
  "Then approve the app under Connected apps. It reads nothing until you do.",
  "Other AI apps: create a token above and copy it. It is shown only once.",
  "Add Flump as a custom connector (an MCP server) at the address below, and paste the token when asked.",
  "Ask about the figures you have saved. You can disconnect it here at any time.",
] as const;

/** A positive toast through the app's ToastProvider; a no-op without one (isolated tests). */
const useNotify = () => {
  const toast = useOptionalToast()?.toast;
  return useCallback((title: string) => toast?.({ title, tone: "positive" }), [toast]);
};

const downloadFile = (contents: string, type: string, extension: string) => {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `flump-context-pack-${new Date().toISOString().slice(0, 10)}.${extension}`;
  a.click();
  URL.revokeObjectURL(url);
};

/**
 * Two Connect AI tab sections: Connect AI (facts, tokens and their setup) and the summary
 * export. Every completed action shows on the card and also raises a toast.
 */
export const McpConnectionCard: FC<McpConnectionCardProps> = ({
  initialTokens = [],
  onGenerateToken,
  onRevokeToken,
  onFetchContextPack,
  guideUrl,
  serverUrl,
  sharesData,
  showPersonalDetails = false,
  className,
}) => {
  const notify = useNotify();
  const [tokens, setTokens] = useState<Array<McpTokenItem>>(initialTokens);
  const [hideInSummary, setHideInSummary] = useState<boolean>(true);
  // Names stay hidden in the summary unless the person shows them to AI and also turns this off.
  const anonymizeInstitutions = !showPersonalDetails || hideInSummary;
  const needsData = sharesData === false;
  const [showGenerateForm, setShowGenerateForm] = useState<boolean>(false);
  const [tokenName, setTokenName] = useState<string>("Claude Desktop");
  const [expirySelection, setExpirySelection] = useState<string>("90");
  const [allowStaging, setAllowStaging] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [exportingContextPack, setExportingContextPack] = useState<boolean>(false);
  const [exportedSuccess, setExportedSuccess] = useState<boolean>(false);
  /** A safe, user-facing message from the last failed create or export. */
  const [actionError, setActionError] = useState<string | null>(null);
  /** Set when the last create was refused because Connect AI is part of Flump Plus. */
  const [plusPrompt, setPlusPrompt] = useState<PlusPromptKind | null>(null);
  /** The token waiting on the disconnect confirmation. */
  const [revokeTarget, setRevokeTarget] = useState<McpTokenItem | null>(null);
  const [revoking, setRevoking] = useState<boolean>(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const errorText = (e: unknown, fallback: string) =>
    e instanceof Error && SAFE_MESSAGES.has(e.message) ? e.message : fallback;

  const handleCopyToken = async (text: string) => {
    if (!navigator.clipboard) {
      return;
    }
    await navigator.clipboard.writeText(text);
    setCopiedToken(true);
    notify("Token copied");
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleCreateToken = async () => {
    if (!tokenName.trim()) {
      return;
    }
    setGenerating(true);
    setActionError(null);
    setPlusPrompt(null);
    try {
      // The API only issues expiring tokens (E17 D5-A, E20-N16): 7, 30, 90 or 365 days.
      const expiryDays = TOKEN_EXPIRY_DAYS.find((d) => String(d) === expirySelection) ?? 90;

      // Tokens are only ever issued by the backend. With no handler wired there is nothing to
      // create (E16 D8-A: the old client-side random token was fake and has been removed).
      if (!onGenerateToken) {
        return;
      }
      const result: CreatedTokenResult = await onGenerateToken(
        tokenName.trim(),
        expiryDays,
        allowStaging,
      );

      setNewlyCreatedToken(result.rawToken);
      setTokens((prev) => [
        {
          id: result.id,
          name: result.name,
          tokenPrefix: result.tokenPrefix,
          scopes: result.scopes,
          anonymizeInstitutions: result.anonymizeInstitutions,
          expiresAt: result.expiresAt,
          lastUsedAt: null,
          totalToolCalls: 0,
          createdAt: new Date().toISOString(),
          isRevoked: false,
          isExpired: false,
        },
        ...prev,
      ]);
      setShowGenerateForm(false);
      setAllowStaging(false);
    } catch (error) {
      if (error instanceof PlusPromptError) {
        setPlusPrompt(error.prompt);
        return;
      }
      setActionError(errorText(error, CREATE_FAILED));
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) {
      return;
    }
    const { id } = revokeTarget;
    setRevoking(true);
    setRevokeError(null);
    try {
      if (onRevokeToken) {
        await onRevokeToken(id);
      }
    } catch (error) {
      setRevokeError(errorText(error, REVOKE_FAILED));
      return;
    } finally {
      setRevoking(false);
    }
    setTokens((prev) => prev.map((t) => (t.id === id ? { ...t, isRevoked: true } : t)));
    setRevokeTarget(null);
    notify("Token disconnected");
  };

  const handleExportContextPack = async (format: "clipboard" | "json" | "markdown") => {
    setExportingContextPack(true);
    setActionError(null);
    try {
      const data: ContextPackExport = onFetchContextPack
        ? await onFetchContextPack(anonymizeInstitutions)
        : {
            pack: {
              metadata: {
                isAnonymized: anonymizeInstitutions,
                generatedAt: new Date().toISOString(),
              },
            },
            markdown: `# Flump context pack\nAnonymised: ${anonymizeInstitutions ? "yes" : "no"}\n`,
          };

      if (format === "clipboard") {
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(data.markdown);
          setExportedSuccess(true);
          notify("Summary copied");
          setTimeout(() => setExportedSuccess(false), 2500);
        }
      } else if (format === "json") {
        downloadFile(JSON.stringify(data.pack, null, 2), "application/json", "json");
      } else {
        downloadFile(data.markdown, "text/markdown", "md");
      }
    } catch (error) {
      setActionError(
        error instanceof Error && error.message === EXPORT_NEEDS_DATA
          ? EXPORT_NEEDS_DATA
          : EXPORT_FAILED,
      );
    } finally {
      setExportingContextPack(false);
    }
  };

  const tokenRows =
    tokens.length > 0 ? (
      <ul
        aria-label="Connection tokens"
        className={tokenList()}
        data-testid="active-tokens-table"
        id="active-tokens-table"
      >
        {tokens.map((tok) => (
          <li
            className={tokenRow()}
            data-testid={`token-row-${tok.id}`}
            id={`token-row-${tok.id}`}
            key={tok.id}
          >
            <div className={tokenCell({ part: "name" })}>
              <span className={tokenLabel()}>{tok.name}</span>
              <StatusBadge size="sm" variant="neutral">
                {tok.isRevoked ? "Disconnected" : tok.isExpired ? "Expired" : "Active"}
              </StatusBadge>
            </div>
            <div className={tokenCell()}>
              <code className={tokenPrefix()}>{tok.tokenPrefix}</code>
            </div>
            {tok.scopes.includes(STAGE_SCOPE) ? (
              <div className={tokenCell()}>
                <StatusBadge size="sm" variant="neutral">
                  Can propose changes
                </StatusBadge>
              </div>
            ) : null}
            <div className={tokenCell({ part: "usage" })}>
              <span>
                {tok.lastUsedAt
                  ? `Last used ${new Date(tok.lastUsedAt).toLocaleDateString("en-GB")}`
                  : "Not used yet"}
              </span>
              <span>{requestCount(tok.totalToolCalls)}</span>
            </div>
            {!tok.isRevoked && !tok.isExpired ? (
              <div className={tokenCell({ part: "action" })}>
                <Button
                  aria-label={`Disconnect ${tok.name}`}
                  data-testid={`revoke-token-${tok.id}`}
                  id={`revoke-token-${tok.id}`}
                  size="sm"
                  type="button"
                  variant="dangerSubtle"
                  onClick={() => {
                    setRevokeError(null);
                    setRevokeTarget(tok);
                  }}
                >
                  Disconnect
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <div className={cx(tabStack(), className)}>
      <PageSection
        description="Create a token to let an AI assistant read the figures you have saved in Flump."
        headingId="ai-connections-heading"
        icon={Bot}
        id="ai-connections-card"
        title="Connect AI (preview)"
        tone="neutral"
      >
        <Card grain="standard" className={sectionCard()}>
          <ul className={factList()} data-testid="ai-connection-facts" id="ai-connection-facts">
            <li>Flump calculates the figures it sends to the assistant.</li>
            <li>{NAMES_FACT}</li>
            <li>Flump has no feature to make payments.</li>
            <li>Each connection can make up to {REQUESTS_PER_MINUTE} requests a minute.</li>
          </ul>

          {actionError ? (
            <p
              className={statusText({ tone: "danger" })}
              data-testid="mcp-token-error"
              id="mcp-token-error"
              role="alert"
            >
              {actionError}
            </p>
          ) : null}

          {plusPrompt ? <PlusPrompt kind={plusPrompt} refused /> : null}

          {newlyCreatedToken ? (
            <InlineAlert
              action={
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => void handleCopyToken(newlyCreatedToken)}
                >
                  <Icon icon={copiedToken ? Check : Copy} size="sm" stamp="small" />
                  {copiedToken ? "Copied" : "Copy"}
                </Button>
              }
              data-testid="new-token-banner"
              id="new-token-banner"
              title="Token created"
              tone="positive"
            >
              Copy it now. It will not be shown again.
              <code className={tokenValue()}>{newlyCreatedToken}</code>
            </InlineAlert>
          ) : null}

          {!onGenerateToken ? (
            <p className={statusText()} data-testid="token-creation-unavailable">
              Connection tokens are not available yet. You can still export a summary below.
            </p>
          ) : needsData ? (
            <p className={statusText()} data-testid="token-needs-data" id="token-needs-data">
              {DATA_ACCESS_REQUIRED}{" "}
              <a className={setupLink()} href={`#${AI_DATA_ACCESS_ANCHOR}`}>
                {GO_TO_DATA_ACCESS}
              </a>
            </p>
          ) : !showGenerateForm ? (
            <div className={actionRow()}>
              <Button
                data-testid="generate-token-trigger"
                id="generate-token-trigger"
                size="sm"
                variant="primary"
                onClick={() => setShowGenerateForm(true)}
              >
                <Icon icon={KeyRound} size="sm" />
                Create token
              </Button>
            </div>
          ) : (
            <div className={formStack()} data-testid="token-generate-form" id="token-generate-form">
              <div className={formGrid()}>
                <FormField id="mcp-token-name" label="Connection name">
                  {(field) => (
                    <TextInput
                      {...controlProps(field)}
                      placeholder="For example, Claude Desktop"
                      size="sm"
                      type="text"
                      value={tokenName}
                      onChange={(e) => setTokenName(e.target.value)}
                    />
                  )}
                </FormField>
                <FormField id="mcp-token-expiry" label="Token expires after">
                  {(field) => (
                    <Select
                      {...controlProps(field)}
                      options={EXPIRY_OPTIONS}
                      size="sm"
                      value={expirySelection}
                      onChange={(e) => setExpirySelection(e.target.value)}
                    />
                  )}
                </FormField>
              </div>

              <Switch
                checked={allowStaging}
                data-testid="mcp-token-allow-staging"
                hint={STAGING_TOGGLE_HINT}
                id="mcp-token-allow-staging"
                label={STAGING_TOGGLE_LABEL}
                onChange={(e) => setAllowStaging(e.target.checked)}
              />

              <FormActions>
                <Button size="sm" variant="ghost" onClick={() => setShowGenerateForm(false)}>
                  Cancel
                </Button>
                <Button
                  data-testid="confirm-generate-token"
                  disabled={!tokenName.trim()}
                  id="confirm-generate-token"
                  pending={generating}
                  size="sm"
                  variant="primary"
                  onClick={() => void handleCreateToken()}
                >
                  Create token
                </Button>
              </FormActions>
            </div>
          )}

          {tokenRows}

          <CollapsibleDrawer title={HOW_TO_CONNECT_TITLE} variant="quiet">
            <div className={setupNote()} data-testid="set-up-panel" id="set-up-panel">
              <ol className={setupSteps()}>
                {HOW_TO_CONNECT_STEPS.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {serverUrl ? (
                <div className={serverRow()}>
                  <code className={tokenPrefix()} data-testid="mcp-server-url">
                    {serverUrl}
                  </code>
                  <Button
                    aria-label="Copy the server address"
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!navigator.clipboard) {
                        return;
                      }
                      void navigator.clipboard
                        .writeText(serverUrl)
                        .then(() => notify("Address copied"));
                    }}
                  >
                    <Icon icon={Copy} size="sm" stamp="small" />
                    Copy
                  </Button>
                </div>
              ) : null}
              {guideUrl ? (
                // oxlint-disable-next-line react/jsx-no-target-blank -- a link to our own marketing site: noopener blocks window.opener, and the origin referrer stays for its analytics.
                <a className={setupLink()} href={guideUrl} rel="noopener" target="_blank">
                  Connect AI on the Flump website
                  <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                </a>
              ) : null}
            </div>
          </CollapsibleDrawer>
        </Card>
      </PageSection>

      <PageSection
        description="Copy a summary of your figures to paste into any AI assistant, without connecting one."
        headingId="context-pack-heading"
        icon={ClipboardCopy}
        id="offline-context-pack-card"
        title="Export a summary for an AI assistant"
        tone="neutral"
      >
        <Card grain="standard" className={sectionCard()}>
          {needsData ? (
            <p className={statusText()} data-testid="export-needs-data" id="export-needs-data">
              {EXPORT_NEEDS_DATA}{" "}
              <a className={setupLink()} href={`#${AI_DATA_ACCESS_ANCHOR}`}>
                {GO_TO_DATA_ACCESS}
              </a>
            </p>
          ) : null}

          {showPersonalDetails ? (
            <Switch
              checked={hideInSummary}
              data-testid="mcp-anonymize-toggle"
              id="mcp-anonymize-toggle"
              label={SUMMARY_HIDE_LABEL}
              onChange={(e) => setHideInSummary(e.target.checked)}
            />
          ) : null}

          <div className={actionRow()}>
            <Button
              data-testid="copy-context-pack-btn"
              disabled={exportingContextPack || needsData}
              id="copy-context-pack-btn"
              size="sm"
              variant="secondary"
              onClick={() => void handleExportContextPack("clipboard")}
            >
              <Icon icon={exportedSuccess ? Check : Copy} size="sm" stamp="small" />
              {exportedSuccess ? "Copied" : "Copy summary"}
            </Button>
            <Button
              data-testid="download-md-btn"
              disabled={exportingContextPack || needsData}
              id="download-md-btn"
              size="sm"
              variant="outline"
              onClick={() => void handleExportContextPack("markdown")}
            >
              <Icon icon={Download} size="sm" stamp="small" />
              Download as Markdown
            </Button>
            <Button
              data-testid="download-json-btn"
              disabled={exportingContextPack || needsData}
              id="download-json-btn"
              size="sm"
              variant="outline"
              onClick={() => void handleExportContextPack("json")}
            >
              <Icon icon={Download} size="sm" stamp="small" />
              Download as JSON
            </Button>
          </div>
        </Card>
      </PageSection>

      <ConfirmDialog
        scope="bulk"
        confirmLabel="Disconnect"
        description="The assistant using this token loses access straight away. This cannot be undone."
        error={revokeError}
        id="revoke-token-dialog"
        open={revokeTarget !== null}
        pending={revoking}
        pendingLabel="Disconnecting"
        title={revokeTarget ? `Disconnect ${revokeTarget.name}?` : "Disconnect this token?"}
        tone="danger"
        onConfirm={handleConfirmRevoke}
        onOpenChange={(open) => {
          if (!open && !revoking) {
            setRevokeTarget(null);
          }
        }}
      />
    </div>
  );
};
