import {
  AI_CONNECTIONS,
  CONTEXT_PACK,
  CREATE_FAILED,
  DATA_ACCESS_REQUIRED,
  EXPORT_FAILED,
  EXPORT_NEEDS_DATA,
  GO_TO_DATA_ACCESS,
  HOW_TO_CONNECT,
  RATE_LIMITED,
  REVOKE_DIALOG,
  REVOKE_FAILED,
  TOKEN_BANNER,
  TOKEN_EXPIRY_DAYS,
  TOKEN_EXPIRY_OPTIONS,
  TOKEN_FORM,
  TOKEN_ROW,
  TOKENS_UNAVAILABLE,
} from "@flump/copy/connectAi";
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

export {
  CREATE_FAILED,
  DATA_ACCESS_REQUIRED,
  EXPORT_NEEDS_DATA,
  RATE_LIMITED,
  REVOKE_FAILED,
  TOKENS_UNAVAILABLE,
};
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
export const HOW_TO_CONNECT_TITLE = HOW_TO_CONNECT.title;
export const HOW_TO_CONNECT_STEPS = HOW_TO_CONNECT.steps;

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
  const [tokenName, setTokenName] = useState<string>(TOKEN_FORM.defaultName);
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
    notify(TOKEN_BANNER.copiedToast);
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
    notify(REVOKE_DIALOG.disconnectedToast);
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
          notify(CONTEXT_PACK.copiedToast);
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
        aria-label={AI_CONNECTIONS.tokenListLabel}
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
                {tok.isRevoked
                  ? TOKEN_ROW.disconnected
                  : tok.isExpired
                    ? TOKEN_ROW.expired
                    : TOKEN_ROW.active}
              </StatusBadge>
            </div>
            <div className={tokenCell()}>
              <code className={tokenPrefix()}>{tok.tokenPrefix}</code>
            </div>
            {tok.scopes.includes(STAGE_SCOPE) ? (
              <div className={tokenCell()}>
                <StatusBadge size="sm" variant="neutral">
                  {TOKEN_ROW.canPrepareImports}
                </StatusBadge>
              </div>
            ) : null}
            <div className={tokenCell({ part: "usage" })}>
              <span>
                {tok.lastUsedAt
                  ? TOKEN_ROW.lastUsedOn(new Date(tok.lastUsedAt).toLocaleDateString("en-GB"))
                  : TOKEN_ROW.notUsedYet}
              </span>
              <span>{TOKEN_ROW.requestCount(tok.totalToolCalls)}</span>
            </div>
            {!tok.isRevoked && !tok.isExpired ? (
              <div className={tokenCell({ part: "action" })}>
                <Button
                  aria-label={TOKEN_ROW.disconnectLabel(tok.name)}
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
                  {TOKEN_ROW.disconnect}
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
        description={AI_CONNECTIONS.description}
        headingId="ai-connections-heading"
        icon={Bot}
        id="ai-connections-card"
        title={AI_CONNECTIONS.title}
        tone="neutral"
      >
        <Card grain="standard" className={sectionCard()}>
          <ul className={factList()} data-testid="ai-connection-facts" id="ai-connection-facts">
            {AI_CONNECTIONS.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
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
                  {copiedToken ? TOKEN_BANNER.copied : TOKEN_BANNER.copy}
                </Button>
              }
              data-testid="new-token-banner"
              id="new-token-banner"
              title={TOKEN_BANNER.title}
              tone="positive"
            >
              {TOKEN_BANNER.body}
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
                {AI_CONNECTIONS.createTrigger}
              </Button>
            </div>
          ) : (
            <div className={formStack()} data-testid="token-generate-form" id="token-generate-form">
              <div className={formGrid()}>
                <FormField id="mcp-token-name" label={TOKEN_FORM.nameLabel}>
                  {(field) => (
                    <TextInput
                      {...controlProps(field)}
                      placeholder={TOKEN_FORM.nameHint}
                      size="sm"
                      type="text"
                      value={tokenName}
                      onChange={(e) => setTokenName(e.target.value)}
                    />
                  )}
                </FormField>
                <FormField id="mcp-token-expiry" label={TOKEN_FORM.expiryLabel}>
                  {(field) => (
                    <Select
                      {...controlProps(field)}
                      options={[...TOKEN_EXPIRY_OPTIONS]}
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
                hint={TOKEN_FORM.stagingHint}
                id="mcp-token-allow-staging"
                label={TOKEN_FORM.stagingLabel}
                onChange={(e) => setAllowStaging(e.target.checked)}
              />

              <FormActions>
                <Button size="sm" variant="ghost" onClick={() => setShowGenerateForm(false)}>
                  {TOKEN_FORM.cancel}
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
                  {TOKEN_FORM.submit}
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
                    aria-label={HOW_TO_CONNECT.copyAddressLabel}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!navigator.clipboard) {
                        return;
                      }
                      void navigator.clipboard
                        .writeText(serverUrl)
                        .then(() => notify(HOW_TO_CONNECT.addressCopiedToast));
                    }}
                  >
                    <Icon icon={Copy} size="sm" stamp="small" />
                    {HOW_TO_CONNECT.copyAddress}
                  </Button>
                </div>
              ) : null}
              {guideUrl ? (
                // oxlint-disable-next-line react/jsx-no-target-blank -- a link to our own marketing site: noopener blocks window.opener, and the origin referrer stays for its analytics.
                <a className={setupLink()} href={guideUrl} rel="noopener" target="_blank">
                  {HOW_TO_CONNECT.guideLink}
                  <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                </a>
              ) : null}
            </div>
          </CollapsibleDrawer>
        </Card>
      </PageSection>

      <PageSection
        description={CONTEXT_PACK.description}
        headingId="context-pack-heading"
        icon={ClipboardCopy}
        id="offline-context-pack-card"
        title={CONTEXT_PACK.title}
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
              label={CONTEXT_PACK.anonymizeLabel}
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
              {exportedSuccess ? CONTEXT_PACK.copied : CONTEXT_PACK.copySummary}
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
        confirmLabel={REVOKE_DIALOG.confirm}
        description={REVOKE_DIALOG.message}
        error={revokeError}
        id="revoke-token-dialog"
        open={revokeTarget !== null}
        pending={revoking}
        pendingLabel="Disconnecting"
        title={revokeTarget ? REVOKE_DIALOG.title(revokeTarget.name) : REVOKE_DIALOG.fallbackTitle}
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
