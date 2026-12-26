import { WEB_EXPORT } from "@flump/copy/accountData";
import { Download } from "@flump/icons/web";
import { Button, Card, PageSection } from "@repo/ui";
import { useRef, useState } from "react";
import type { FC } from "react";
import { actionWords, sectionCard, statusText } from "~/components/structure/sectionLayout.styles";
import { downloadAccountExport as defaultDownload } from "~/features/settings/accountExport";
import type { ExportFormat } from "~/features/settings/accountExport";
import { DownloadError } from "~/utils/downloadFile";
import { exportButtons, exportMessage } from "./DataExportSection.styles";

type ExportState = "idle" | "pending" | "done" | "rate_limited" | "failed";

const MESSAGES: Partial<Record<ExportState, string>> = {
  done: "Your download has started.",
  rate_limited: WEB_EXPORT.rateLimited,
  failed: WEB_EXPORT.failed,
};

export interface DataExportSectionProps {
  /** Injected for tests and stories; defaults to the real download. */
  download?: (format: ExportFormat) => Promise<void>;
}

/** "Download your data": fetches the JSON file or the spreadsheet through the web server. */
export const DataExportSection: FC<DataExportSectionProps> = ({ download = defaultDownload }) => {
  const [state, setState] = useState<ExportState>("idle");
  const [format, setFormat] = useState<ExportFormat>("json");
  const inFlight = useRef(false);

  const handleDownload = async (wanted: ExportFormat) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setFormat(wanted);
    setState("pending");
    try {
      await download(wanted);
      setState("done");
    } catch (error) {
      setState(
        error instanceof DownloadError && error.reason === "rate_limited"
          ? "rate_limited"
          : "failed",
      );
    } finally {
      inFlight.current = false;
    }
  };

  const message = MESSAGES[state];
  const isError = state === "failed" || state === "rate_limited";

  return (
    <PageSection
      headingId="export-data-heading"
      icon={Download}
      id="export-data-section"
      title={WEB_EXPORT.heading}
      tone="sky"
    >
      <Card grain="standard" className={sectionCard()}>
        <p className={actionWords()}>{WEB_EXPORT.description}</p>
        <div className={exportButtons()}>
          <Button
            id="export-data-button"
            data-testid="export-data-button"
            size="sm"
            type="button"
            variant="outline"
            pending={state === "pending" && format === "json"}
            disabled={state === "pending" && format !== "json"}
            onClick={() => void handleDownload("json")}
          >
            {state === "pending" && format === "json" ? WEB_EXPORT.pending : WEB_EXPORT.button}
          </Button>
          <Button
            id="export-spreadsheet-button"
            data-testid="export-spreadsheet-button"
            size="sm"
            type="button"
            variant="outline"
            pending={state === "pending" && format === "csv"}
            disabled={state === "pending" && format !== "csv"}
            onClick={() => void handleDownload("csv")}
          >
            {state === "pending" && format === "csv"
              ? WEB_EXPORT.pending
              : WEB_EXPORT.spreadsheetButton}
          </Button>
        </div>
        <div className={exportMessage()}>
          {/* The status region stays mounted so the success message is announced; errors are alerts. */}
          {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree. */}
          <div role="status">
            {message && !isError ? (
              <p className={statusText({ tone: "positive" })}>{message}</p>
            ) : null}
          </div>
          {message && isError ? (
            <p className={statusText({ tone: "danger" })} role="alert">
              {message}
            </p>
          ) : null}
        </div>
      </Card>
    </PageSection>
  );
};
