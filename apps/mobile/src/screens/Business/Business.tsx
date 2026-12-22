import type { BusinessCostDto } from "@flump/api-contract";
import {
  BUSINESS_AMOUNT_WORD,
  BUSINESS_CONFIRM,
  BUSINESS_PAGE as COPY,
  BUSINESS_PHONE,
  BUSINESS_SAVED,
  businessCostLine,
  businessMonthLine,
  deleteBusinessCostTitle,
} from "@flump/copy/business";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { moneyIn } from "@flump/copy/splitCosts";
import { businessCostTotals, groupBusinessCosts } from "@flump/finance-engine/business-costs";
import type { BusinessCostRow } from "@flump/finance-engine/business-costs";
import { getUkCalendarDate } from "@flump/finance-engine/self-assessment";
import { displayCurrency, formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { BusinessCostForm } from "../../components/BusinessCostForm/BusinessCostForm";
import { BusinessNameForm } from "../../components/BusinessNameForm/BusinessNameForm";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { TRY_AGAIN } from "../../copy/auth";
import { useBusiness, useBusinessChanges } from "../../data/business";
import type { BusinessChange } from "../../data/business";
import { useProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { createStyles } from "./Business.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface BusinessProps {
  /** Nothing here is held on the phone, so with no connection the page says so. */
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  /** A seam for the tests. */
  now?: () => Date;
}

/**
 * The sheet that is open. `version` is the one an edit sends, so a change made somewhere else
 * meanwhile is refused, not overwritten. A first name has none.
 */
type Open =
  | { kind: "name"; version: string | undefined }
  | { kind: "new-cost" }
  | { kind: "cost"; cost: BusinessCostDto; version: string };

/** `/app/business` on the phone: what the company pays for, and what that comes to. */
export function Business({ offline, onRetry, onSignOut, now = () => new Date() }: BusinessProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { system, chosen } = useMotionPreference();
  const profile = useProfile();
  const query = useBusiness({ enabled: !offline });
  const change = useBusinessChanges();
  const sheetScroll = useRef<ScreenHandle>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** Asked over the open cost. */
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [toast, setToast] = useState<{ text: string; count: number } | null>(null);
  /** The cost whose delete had no clear answer. */
  const [unsureOf, setUnsureOf] = useState<string | null>(null);
  /**
   * The key the next new cost is sent with. It is kept, even from one form to the next, until an
   * answer says what became of it, so a cost whose answer was lost is never added twice.
   */
  const [addKey, setAddKey] = useState(() => Crypto.randomUUID());
  // One save at a time, also between a press and the next render.
  const sending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { data } = query;
  const skeleton = useDelayedLoading(data === undefined && query.error === null && !offline);
  const currency = profile.data?.currency ?? displayCurrency();

  const close = () => {
    setAsking(false);
    setError(null);
    setOpen(null);
  };
  const say = (intent: BusinessChange["intent"]) =>
    setToast((last) => ({ text: BUSINESS_SAVED[intent], count: (last?.count ?? 0) + 1 }));
  const start = (next: Open) => {
    setGone(false);
    setToast(null);
    setUnsureOf(null);
    setError(null);
    setOpen(next);
  };

  // Deleted somewhere else, or here with the answer lost: there is nothing left to change.
  if (open?.kind === "cost" && !saving && data && !data.costs.some((c) => c.id === open.cost.id)) {
    close();
    if (unsureOf === open.cost.id) {
      say("delete-cost");
    } else {
      setGone(true);
    }
  }

  const send = async (request: BusinessChange) => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    setSaving(true);
    setError(null);
    const { outcome, latest } = await change(request);
    sending.current = false;
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    if (
      request.intent === "add-cost" &&
      (outcome.status === "saved" || (outcome.status === "refused" && outcome.keyUsed))
    ) {
      setAddKey(Crypto.randomUUID());
    }
    // A delete that finds nothing to delete has done its job.
    const deleted =
      request.intent === "delete-cost" && !latest?.costs.some((c) => c.id === request.id);
    if (outcome.status === "saved" || deleted) {
      close();
      say(request.intent);
      return;
    }
    if (request.intent === "delete-cost" && outcome.status === "failed") {
      setUnsureOf(request.id);
    }
    if (outcome.status === "conflict") {
      // What was typed stays, and the next save replaces the latest.
      setOpen((form) => withLatest(form, latest));
    }
    setError(
      {
        conflict: CONFLICT_MESSAGE,
        failed: BUSINESS_PHONE.saveFailed,
        refused: outcome.status === "refused" ? outcome.line : "",
      }[outcome.status],
    );
    sheetScroll.current?.scrollToTop();
  };

  // An open form keeps what was typed until the connection is back.
  if (offline && open === null) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }

  const form = () => {
    switch (open?.kind) {
      case "name":
        return (
          <BusinessNameForm
            name={data?.business?.name ?? null}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(name) =>
              void send({ intent: "save-business", body: { name }, version: open.version })
            }
            onCancel={close}
          />
        );
      case "new-cost":
      case "cost":
        return (
          <BusinessCostForm
            cost={open.kind === "cost" ? open.cost : null}
            currency={currency}
            offline={offline}
            saving={saving}
            error={error}
            onSave={(body) =>
              void send(
                open.kind === "cost"
                  ? { intent: "update-cost", id: open.cost.id, body, version: open.version }
                  : { intent: "add-cost", body, key: addKey },
              )
            }
            onDelete={() => setAsking(true)}
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={close}
          />
        );
      default:
        return null;
    }
  };

  const money = (amount: number, other = currency) => moneyIn(other)(amount);
  const costs = data?.costs ?? [];
  const totals = businessCostTotals(costs);
  const groups = groupBusinessCosts(costs, getUkCalendarDate(now()));
  const rows = (of: Array<BusinessCostRow<BusinessCostDto>>) => (
    <Card padding="none">
      {of.map((row, i) => (
        <SplitRow
          key={row.cost.id}
          label={row.cost.name}
          detail={businessCostLine(row, { money, date: formatDate }) || undefined}
          figure={row.amount === null ? COPY.varies : money(row.amount)}
          figureDetail={BUSINESS_AMOUNT_WORD[row.cost.frequency]}
          divided={i > 0}
          onPress={() => start({ kind: "cost", cost: row.cost, version: row.cost.updatedAt })}
          accessibilityHint={BUSINESS_PHONE.openCost}
          testID={`business-cost-${row.cost.id}`}
        />
      ))}
    </Card>
  );

  const body = () => {
    if (data === undefined) {
      return query.error !== null ? (
        <ErrorState
          heading={BUSINESS_PHONE.errorTitle}
          body={BUSINESS_PHONE.errorBody}
          testID="business-error"
          retryTestID="business-retry"
          onRetry={() => void query.refetch()}
        />
      ) : skeleton ? (
        <Skeleton label={BUSINESS_PHONE.loading} testID="business-loading" />
      ) : null;
    }
    const { business } = data;
    if (business === null) {
      return (
        <EmptyState
          title={COPY.emptyTitle}
          description={COPY.emptyDescription}
          actions={[
            {
              label: COPY.start,
              testID: "business-start",
              onPress: () => start({ kind: "name", version: undefined }),
            },
          ]}
          testID="business-empty"
        />
      );
    }
    return (
      <>
        <Text accessibilityRole="header" textStyle="heading.lg" wholeWords>
          {business.name}
        </Text>
        <Text color="secondary">{COPY.description}</Text>
        {query.error === null ? null : (
          <View style={styles.section}>
            <InlineAlert
              tone="info"
              message={BUSINESS_PHONE.outOfDate}
              testID="business-out-of-date"
            />
            <Button
              label={TRY_AGAIN}
              variant="secondary"
              pending={query.isFetching}
              testID="business-read-again"
              onPress={() => void query.refetch()}
            />
          </View>
        )}
        {totals.regular > 0 ? (
          <HeroFigure
            label={COPY.yearTitle}
            value={totals.aYear}
            text={money(totals.aYear)}
            caption={businessMonthLine(money(totals.aMonth), totals.regular)}
            explain={`${COPY.yearExplain} ${COPY.record}`}
            testID="business-year"
          />
        ) : null}
        <Button
          label={COPY.addCost}
          testID="business-add-cost"
          onPress={() => start({ kind: "new-cost" })}
        />
        <View style={styles.section}>
          <SectionHeader
            title={COPY.activeTitle}
            tile={{ name: "briefcase", tone: "rose" }}
            testID="business-costs"
          />
          {groups.active.length > 0 ? (
            rows(groups.active)
          ) : (
            <EmptyState
              title={COPY.noActiveTitle}
              description={COPY.noActiveDescription}
              testID="business-no-costs"
            />
          )}
        </View>
        {groups.planned.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title={COPY.plannedTitle}
              description={COPY.plannedDescription}
              tile={{ name: "calendar-check", tone: "rose" }}
              testID="business-planned"
            />
            {rows(groups.planned)}
          </View>
        ) : null}
        {groups.ended.length > 0 ? (
          <CollapsibleSection title={COPY.endedTitle} testID="business-ended">
            {rows(groups.ended)}
          </CollapsibleSection>
        ) : null}
        <Button
          label={COPY.editName}
          variant="secondary"
          testID="business-edit-name"
          onPress={() => start({ kind: "name", version: business.updatedAt })}
        />
      </>
    );
  };

  return (
    <Screen
      edges={EDGES}
      testID="business"
      onRefresh={data === undefined || offline ? undefined : () => query.refetch()}
    >
      {toast && open === null ? (
        <Toast key={toast.count} message={toast.text} testID="business-toast" />
      ) : null}
      {gone ? <InlineAlert message={BUSINESS_PHONE.gone} testID="business-gone" /> : null}
      {body()}
      <SheetModal
        visible={open !== null}
        animationType={system || chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={saving ? undefined : close}
      >
        {open ? (
          <Screen testID="business-sheet" keyboardAware sheet ref={sheetScroll}>
            {form()}
          </Screen>
        ) : null}
        <ConfirmDialog
          visible={asking && open?.kind === "cost"}
          title={deleteBusinessCostTitle(open?.kind === "cost" ? open.cost.name : "")}
          message={BUSINESS_CONFIRM.deleteDescription}
          confirmLabel={BUSINESS_CONFIRM.delete}
          onConfirm={() => {
            setAsking(false);
            if (open?.kind === "cost") {
              void send({ intent: "delete-cost", id: open.cost.id });
            }
          }}
          onCancel={() => setAsking(false)}
        />
      </SheetModal>
    </Screen>
  );
}

/** The open form, set to send the version now held. */
function withLatest(
  form: Open | null,
  latest: ReturnType<typeof useBusiness>["data"],
): Open | null {
  if (form?.kind === "name") {
    // None once the business itself is gone, so the next save starts it again.
    return { ...form, version: latest?.business?.updatedAt };
  }
  const cost = form?.kind === "cost" && latest?.costs.find((c) => c.id === form.cost.id);
  return cost ? { kind: "cost", cost, version: cost.updatedAt } : form;
}
