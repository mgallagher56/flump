import { changeKindsLine } from "@flump/copy/importReview";
import {
  IMPORT_STATUS_FILTER,
  importHoldsLine,
  importListTitle,
  importStatusName,
} from "@flump/copy/imports";
import { daysLeft } from "@flump/finance-engine/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { useCallback, useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { ImportListRow } from "../../components/ImportListRow/ImportListRow";
import { Screen } from "../../components/Screen/Screen";
import { SelectField } from "../../components/SelectField/SelectField";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import {
  changesExpiryLine,
  expiryLine,
  formatDate,
  LIST_DESCRIPTION,
  LIST_EMPTY_BODY,
  LIST_EMPTY_TITLE,
  outcomeLine,
  PHONE,
} from "../../copy/imports";
import { useImportActions, useImportsQuery } from "../../data/imports";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { createStyles } from "./Imports.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface ImportsProps {
  /** Nothing here is saved on the phone, so offline it says so and sends nothing. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** Opens one import's review (`flump://imports/<id>`). */
  onOpenImport: (id: string) => void;
  /** Injected clock for tests. */
  now?: Date;
}

const ALL = "all";

const STATUS_OPTIONS = [
  { value: ALL, label: IMPORT_STATUS_FILTER.all },
  ...IMPORT_STATUS_FILTER.options,
];

/** For an import still waiting: how long is left, in the words of its kind. */
const expiryFor = (batch: ImportBatch, now: Date | undefined): string | null => {
  if (batch.status !== "staged") {
    return null;
  }
  const days = daysLeft(batch.expiresAt, now);
  return batch.mode === "changes" ? changesExpiryLine(days) : expiryLine(days);
};

const titleOf = (batch: ImportBatch) =>
  importHoldsLine(batch.holds) ?? changeKindsLine(batch.changeKinds) ?? importListTitle(batch.mode);

function ListedImport({
  batch,
  now,
  onOpen,
}: {
  batch: ImportBatch;
  now: Date | undefined;
  onOpen: () => void;
}) {
  const actions = useImportActions(batch.batchId);
  const discard = async () => {
    await actions.discard();
  };
  return (
    <ImportListRow
      title={titleOf(batch)}
      received={formatDate(batch.createdAt)}
      batch={batch}
      outcome={outcomeLine(batch)}
      expiry={expiryFor(batch, now)}
      onOpen={onOpen}
      onDiscard={batch.status === "staged" ? discard : undefined}
      testID={`import-open-${batch.batchId}`}
    />
  );
}

/**
 * The imports an AI connection prepared (`flump://imports`), as web's `ImportsListPage`: every
 * import newest first, each with the day it arrived, its status, what it holds or did, and for one
 * still waiting how long is left and a way to discard it, with web's status filter above them. A row opens its review. Never read offline or kept on the phone, so offline is the Offline state, and a failed
 * read is a failure with Try again, never an empty list.
 */
export function Imports({ offline, onRetry, onSignOut, onOpenImport, now }: ImportsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const query = useImportsQuery({ enabled: !offline });
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState(ALL);
  const { refetch } = query;
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);
  const loading = query.data === undefined && query.error === null;
  const skeleton = useDelayedLoading(loading && !offline);
  if (offline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }
  const description = (
    <Text color="secondary" testID="imports-description">
      {LIST_DESCRIPTION}
    </Text>
  );
  if (query.data === undefined) {
    return (
      <Screen edges={EDGES} testID="imports">
        {description}
        {query.error !== null ? (
          <ErrorState
            heading={PHONE.loadErrorHeading}
            body={PHONE.loadErrorBody}
            retryLabel={PHONE.tryAgain}
            testID="imports-error"
            retryTestID="imports-retry"
            onRetry={() => void refetch()}
          />
        ) : skeleton ? (
          <Skeleton label={PHONE.loading} testID="imports-loading" />
        ) : null}
      </Screen>
    );
  }
  const batches = query.data;
  if (batches.length === 0) {
    return (
      <Screen edges={EDGES} testID="imports" onRefresh={refresh}>
        {description}
        <EmptyState title={LIST_EMPTY_TITLE} description={LIST_EMPTY_BODY} testID="imports-empty" />
      </Screen>
    );
  }
  return (
    <Screen edges={EDGES} scroll={false} testID="imports">
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.content}
        data={status === ALL ? batches : batches.filter((b) => importStatusName(b) === status)}
        keyExtractor={(batch) => batch.batchId}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        ListHeaderComponent={
          <View style={styles.header}>
            {description}
            <FormField label={IMPORT_STATUS_FILTER.label}>
              <SelectField
                label={IMPORT_STATUS_FILTER.label}
                options={STATUS_OPTIONS}
                value={status}
                onChange={setStatus}
                testID="imports-status"
              />
            </FormField>
          </View>
        }
        ListEmptyComponent={
          <Text color="secondary" testID="imports-none-match">
            {IMPORT_STATUS_FILTER.empty}
          </Text>
        }
        renderItem={({ item }) => (
          <ListedImport batch={item} now={now} onOpen={() => onOpenImport(item.batchId)} />
        )}
        testID="imports-list"
      />
    </Screen>
  );
}
