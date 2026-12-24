import { changeKindsLine } from "@flump/copy/importReview";
import { DISCARD_IMPORT, importHoldsLine, importListTitle } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import {
  Card,
  CollapsibleDrawer,
  EmptyState,
  PageBody,
  PageHeader,
  Table,
  TableFilterSelect,
  TableToolbar,
  TBody,
  Td,
  THead,
  Th,
  Tr,
  useTableFilter,
  useTableSort,
  VisuallyHidden,
} from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import {
  balancesLabel,
  changesLabel,
  changesToReview,
  formatDate,
  LIST_DESCRIPTION,
  LIST_EMPTY_BODY,
  LIST_EMPTY_TITLE,
  STATUS_LABEL,
} from "../../importCopy";
import { DiscardImport } from "../DiscardImport/DiscardImport";
import { ImportStatusBadge } from "../ImportStatusBadge/ImportStatusBadge";
import { actionCell, openLink, row, tableCard, titleCell } from "./ImportsListPage.styles";

/** Lists longer than this go inside a CollapsibleDrawer (AGENTS.md section 3). */
const MAX_OPEN_ROWS = 8;

export interface ImportsListPageProps {
  batches: ReadonlyArray<ImportBatch>;
  onDiscard: (batchId: string) => Promise<ImportBatch>;
}

function outcome(b: ImportBatch): string {
  const changes = b.mode === "changes" ? b.counts.changes : undefined;
  if (b.status === "staged") {
    return changes
      ? changesToReview(changes.add + changes.edit + changes.delete)
      : `${balancesLabel(b.counts.staged)} to review`;
  }
  const saved = changes ? (changes.saved ?? 0) : (b.counts.new ?? 0) + (b.counts.overwrite ?? 0);
  if (b.status === "committed") {
    return `${saved} saved`;
  }
  if (b.status === "reverted") {
    // The status beside it already says "Undone": this says how much had been saved.
    return changes ? changesLabel(saved) : balancesLabel(saved);
  }
  return "Cleared without saving";
}

const statusName = (b: ImportBatch) =>
  b.discardedAt ? DISCARD_IMPORT.status : STATUS_LABEL[b.status];

const STATUS_FILTER_OPTIONS = [...Object.values(STATUS_LABEL), DISCARD_IMPORT.status].map(
  (label) => ({ value: label, label }),
);

const titleOf = (b: ImportBatch) =>
  importHoldsLine(b.holds) ?? changeKindsLine(b.changeKinds) ?? importListTitle(b.mode);

/** The user's imports, newest first. The whole row opens the import it is about. */
export const ImportsListPage: FC<ImportsListPageProps> = ({ batches, onDiscard }) => {
  const [said, setSaid] = useState("");
  const { filteredRows, filterValues, setFilter } = useTableFilter({
    rows: batches,
    filters: { status: statusName },
  });
  const { sortedRows, getSortProps } = useTableSort({
    rows: filteredRows,
    columns: {
      title: { value: titleOf },
      received: { value: (b) => new Date(b.createdAt), firstDirection: "desc" },
      status: { value: statusName },
      outcome: { value: outcome },
    },
  });
  const table = (
    <>
      <TableToolbar>
        <TableFilterSelect
          allLabel="All statuses"
          label="Status"
          options={STATUS_FILTER_OPTIONS}
          value={filterValues.status}
          onChange={(v) => setFilter("status", v)}
        />
      </TableToolbar>
      <Table caption="Your imports" stacked>
        <THead>
          <Tr>
            <Th text {...getSortProps("title")}>
              Import
            </Th>
            <Th {...getSortProps("received")}>Received</Th>
            <Th text {...getSortProps("status")}>
              Status
            </Th>
            <Th text {...getSortProps("outcome")}>
              Outcome
            </Th>
            <Th align="end">
              <VisuallyHidden>Action</VisuallyHidden>
            </Th>
          </Tr>
        </THead>
        <TBody>
          {sortedRows.map((b) => (
            <Tr className={row()} key={b.batchId}>
              <Th className={titleCell()} scope="row" text>
                <Link
                  className={openLink()}
                  data-testid={`import-open-${b.batchId}`}
                  id={`import-open-${b.batchId}`}
                  to={`/app/imports/${b.batchId}`}
                >
                  <VisuallyHidden>{b.status === "staged" ? "Review: " : "View: "}</VisuallyHidden>
                  {titleOf(b)}
                </Link>
              </Th>
              <Td label="Received">{formatDate(b.createdAt)}</Td>
              <Td label="Status">
                <ImportStatusBadge batch={b} size="sm" />
              </Td>
              <Td label="Outcome">{outcome(b)}</Td>
              <Td align="end" className={actionCell()} label="Action">
                {b.status === "staged" ? (
                  <DiscardImport
                    of={{
                      id: b.batchId,
                      name: titleOf(b),
                      focusAfterId: `import-open-${b.batchId}`,
                    }}
                    onDiscard={() => onDiscard(b.batchId)}
                    onDiscarded={() => setSaid(`${DISCARD_IMPORT.doneTitle}: ${titleOf(b)}`)}
                  />
                ) : null}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </>
  );

  return (
    <PageBody data-testid="imports-list" id="imports-list">
      {/* Opened from Settings > Connect AI. */}
      <BackLink to="/app/settings?tab=connect-ai">Back to settings</BackLink>
      <PageHeader description={LIST_DESCRIPTION} title="Imports" />
      <VisuallyHidden>
        <span aria-live="polite" data-testid="imports-said" id="imports-said">
          {said}
        </span>
      </VisuallyHidden>
      {batches.length === 0 ? (
        <EmptyState description={LIST_EMPTY_BODY} id="imports-empty" title={LIST_EMPTY_TITLE} />
      ) : batches.length > MAX_OPEN_ROWS ? (
        <CollapsibleDrawer
          className={tableCard()}
          closedLabel="Show imports"
          defaultOpen
          itemCount={batches.length}
          itemNoun={{ one: "import", other: "imports" }}
          openLabel="Hide imports"
          title="All imports"
        >
          {table}
        </CollapsibleDrawer>
      ) : (
        <Card
          grain="standard"
          as="section"
          aria-label="All imports"
          className={tableCard()}
          padding="md"
        >
          {table}
        </Card>
      )}
    </PageBody>
  );
};
