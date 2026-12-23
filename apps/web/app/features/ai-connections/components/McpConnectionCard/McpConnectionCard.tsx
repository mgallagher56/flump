import {
  CONTEXT_PACK,
  EXPORT_FAILED,
  EXPORT_NEEDS_DATA,
  GO_TO_DATA_ACCESS,
  REVOKE_DIALOG,
  REVOKE_FAILED,
  CONNECTED_APPS,
  SAVED_TOKENS,
  TOKEN_ROW,
  TOKENS_UNAVAILABLE,
} from "@flump/copy/connectAi";
import { ClipboardCopy, Copy, Download, KeyRound } from "@flump/icons/web";
import { PRODUCT } from "@flump/product";
import {
  Button,
  Card,
  ConfirmDialog,
  Icon,
  CollapsibleSection,
  StatusBadge,
  Switch,
  useOptionalToast,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { Check } from "lucide-react";
import { useCallback, useState } from "react";
import type { FC } from "react";
import { sectionCard, statusText, tabStack } from "~/components/structure/sectionLayout.styles";
import { AI_DATA_ACCESS_ANCHOR } from "../AiDataAccessCard/AiDataAccessCard";
import { LoadFailed } from "../LoadFailed/LoadFailed";
import {
  actionRow,
  setupLink,
  tokenCell,
  tokenDetails,
  tokenLabel,
  tokenList,
  tokenPrefix,
  tokenRow,
} from "./McpConnectionCard.styles";

export { EXPORT_NEEDS_DATA, REVOKE_FAILED, TOKENS_UNAVAILABLE };
/** The only messages the card shows; anything else falls back to a fixed line. */
const SAFE_MESSAGES = new Set([TOKENS_UNAVAILABLE, REVOKE_FAILED]);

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

/** A context pack as exported: the pack is only serialised to JSON, so its shape is not read. */
interface ContextPackExport {
  pack: unknown;
  markdown: string;
}

export interface McpConnectionCardProps {
  initialTokens?: Array<McpTokenItem>;
  /** The saved tokens could not be read: said with Try again, so a live token is never just gone. */
  tokensFailed?: boolean;
  onReloadTokens?: () => void;
  onRevokeToken?: (tokenId: string) => Promise<void>;
  onFetchContextPack?: (anonymize: boolean) => Promise<ContextPackExport>;
  /**
   * Whether at least one data set is shared with AI. False holds back the summary export with
   * a line pointing at What AI can use; undefined (not known yet) leaves it to the server, which refuses with 409 `ai_data_access_required`.
   */
  sharesData?: boolean;
  /**
   * Whether names and details are shown to AI. Only then does the summary offer a switch, which
   * starts on (hidden) and can only hide more.
   */
  showPersonalDetails?: boolean;
  className?: string;
}

/** A positive toast through the app's ToastProvider; a no-op without one (isolated tests). */
const useNotify = () => {
  const toast = useOptionalToast()?.toast;
  return useCallback((title: string) => toast?.({ title, tone: "positive" }), [toast]);
};

const downloadFile = (contents: string, type: string, extension: string) => {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${PRODUCT.fileSlug}-context-pack-${new Date().toISOString().slice(0, 10)}.${extension}`;
  a.click();
  URL.revokeObjectURL(url);
};

/**
 * The Connect AI tab's saved tokens, for a person who still has one from before AI apps connected by
 * signing in only (24 December 2026), and the summary export. Every completed action shows on the card and also raises a toast.
 */
export const McpConnectionCard: FC<McpConnectionCardProps> = ({
  initialTokens = [],
  tokensFailed = false,
  onReloadTokens,
  onRevokeToken,
  onFetchContextPack,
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
  const [exportingContextPack, setExportingContextPack] = useState<boolean>(false);
  const [exportedSuccess, setExportedSuccess] = useState<boolean>(false);
  /** A safe, user-facing message from the last failed export. */
  const [actionError, setActionError] = useState<string | null>(null);
  /** The token waiting on the disconnect confirmation. */
  const [revokeTarget, setRevokeTarget] = useState<McpTokenItem | null>(null);
  const [revoking, setRevoking] = useState<boolean>(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const errorText = (e: unknown, fallback: string) =>
    e instanceof Error && SAFE_MESSAGES.has(e.message) ? e.message : fallback;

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
            markdown: `# ${PRODUCT.name} context pack\nAnonymised: ${anonymizeInstitutions ? "yes" : "no"}\n`,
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
        aria-label={SAVED_TOKENS.listLabel}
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
            <div className={tokenDetails()}>
              <div className={tokenCell()}>
                <span className={tokenLabel()}>{tok.name}</span>
                <StatusBadge size="sm" variant="neutral">
                  {tok.isRevoked
                    ? TOKEN_ROW.disconnected
                    : tok.isExpired
                      ? TOKEN_ROW.expired
                      : TOKEN_ROW.active}
                </StatusBadge>
              </div>
              <div className={tokenCell({ part: "details" })}>
                <code className={tokenPrefix()}>{tok.tokenPrefix}</code>
                {tok.scopes.includes(STAGE_SCOPE) ? (
                  <StatusBadge size="sm" variant="neutral">
                    {TOKEN_ROW.canPrepareImports}
                  </StatusBadge>
                ) : null}
              </div>
              <div className={tokenCell({ part: "usage" })}>
                <span>
                  {tok.lastUsedAt
                    ? TOKEN_ROW.lastUsedOn(new Date(tok.lastUsedAt).toLocaleDateString("en-GB"))
                    : TOKEN_ROW.notUsedYet}
                </span>
                <span>{TOKEN_ROW.requestCount(tok.totalToolCalls)}</span>
              </div>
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
      {tokenRows || tokensFailed ? (
        <CollapsibleSection
          defaultOpen
          description={SAVED_TOKENS.description}
          headingId="ai-connections-heading"
          icon={KeyRound}
          id="ai-connections-card"
          title={SAVED_TOKENS.title}
          tone="accent"
        >
          <Card grain="standard" className={sectionCard()}>
            {tokensFailed ? (
              <LoadFailed
                id="saved-tokens-failed"
                message={SAVED_TOKENS.loadFailed}
                retryLabel={CONNECTED_APPS.tryAgain}
                onRetry={onReloadTokens}
              />
            ) : null}
            {tokenRows}
          </Card>
        </CollapsibleSection>
      ) : null}

      <CollapsibleSection
        description={CONTEXT_PACK.description}
        headingId="context-pack-heading"
        icon={ClipboardCopy}
        id="offline-context-pack-card"
        title={CONTEXT_PACK.title}
        tone="sky"
      >
        <Card grain="standard" className={sectionCard()}>
          {actionError ? (
            <p
              className={statusText({ tone: "danger" })}
              data-testid="context-pack-error"
              id="context-pack-error"
              role="alert"
            >
              {actionError}
            </p>
          ) : null}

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
      </CollapsibleSection>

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
