import { FEATURE_STATES } from "@flump/api-contract";
import type { AdminFeatureDto, FeatureKey, FeatureState } from "@flump/api-contract";
import { Button, Card, Checkbox, InlineAlert, SegmentedControl, TableToolbar } from "@repo/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { useFetcher, useFetchers } from "react-router";
import {
  countAreas,
  matchesSearch,
  nameAreas,
  ROLLOUT_ACTION,
  STATE_FETCHER_PREFIX,
  STATE_LABEL,
  versionOf,
} from "../../rolloutAdmin";
import type { BulkStateResult, SignInAgain, StateChange, StateFilter } from "../../rolloutAdmin";
import { BulkStateBar } from "../BulkStateBar/BulkStateBar";
import { FeatureFlagRow } from "../FeatureFlagRow/FeatureFlagRow";
import {
  flagAreas,
  flagEmpty,
  flagFoot,
  flagList,
  flagListHead,
  flagResult,
  flagRows,
  flagShownCount,
} from "./FeatureFlagList.styles";

export interface FeatureFlagListProps {
  features: ReadonlyArray<AdminFeatureDto>;
  /** Today's UK date (YYYY-MM-DD), the latest date a step can be recorded on. */
  today: string;
  signInAgain: SignInAgain;
}

/** A refusal of the whole change carries only its message. */
type BulkAnswer = BulkStateResult | { success: false; error: string };

/** "3 areas set to Testers." and, when some were not saved, why and which. */
function resultLines(answer: BulkAnswer): Array<string> {
  if (!("changed" in answer)) {
    return [answer.error];
  }
  const done =
    answer.changed.length > 0
      ? [`${countAreas(answer.changed.length)} set to ${STATE_LABEL[answer.state]}.`]
      : [];
  return answer.notChanged.length > 0
    ? [
        ...done,
        answer.conflict
          ? `Changed somewhere else, so not saved: ${nameAreas(answer.notChanged)}.`
          : `Not saved: ${nameAreas(answer.notChanged)}. ${answer.error ?? ""}`.trim(),
      ]
    : done;
}

/**
 * Every area on the rollout page, one line each, with a search by name and a filter by state.
 * Ticked areas are set to one state together from the bar at the foot. Ticks stay when the search
 * or filter changes, so a set can be gathered from several searches.
 */
export const FeatureFlagList: FC<FeatureFlagListProps> = ({ features, today, signInAgain }) => {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StateFilter>("all");
  // Rows changed by hand since the search or filter was: they stay, so the next row does not jump up
  // under the pointer and a row tried again keeps the focus.
  const [kept, setKept] = useState<ReadonlySet<FeatureKey>>(new Set());
  // Rows whose last change was not saved: they stay in view, so the reason is never missed.
  const [failed, setFailed] = useState<ReadonlySet<FeatureKey>>(new Set());
  const [selected, setSelected] = useState<ReadonlySet<FeatureKey>>(new Set());
  const [openKey, setOpenKey] = useState<FeatureKey | null>(null);
  const bulk = useFetcher<BulkAnswer>({ key: "rollout-bulk" });
  const resultRef = useRef<HTMLDivElement>(null);
  const areasRef = useRef<HTMLDivElement>(null);
  // A row still saving has a new state and version on the way: a change to several waits for it.
  const rowSaving = useFetchers().some(
    ({ key, state }) => key.startsWith(STATE_FETCHER_PREFIX) && state !== "idle",
  );

  const saving = bulk.state !== "idle";
  const answer = saving ? undefined : bulk.data;
  // Once a change is saved, its areas are unticked. The ones not saved stay ticked to try again, as
  // do any ticked in the meantime.
  const [seenAnswer, setSeenAnswer] = useState<BulkAnswer | undefined>(answer);
  if (answer && answer !== seenAnswer) {
    setSeenAnswer(answer);
    if ("changed" in answer) {
      const next = new Set(selected);
      for (const key of answer.changed) {
        next.delete(key);
      }
      setSelected(next);
    }
  }
  // The result shows where the bar was until it is dismissed or the next area is ticked.
  const [dismissed, setDismissed] = useState<BulkAnswer | undefined>(undefined);
  const result = answer === dismissed ? undefined : answer;
  // The button that was pressed has gone: the result takes the focus.
  useEffect(() => {
    if (answer) {
      resultRef.current?.focus({ preventScroll: true });
    }
  }, [answer]);

  const shown = features.filter(
    ({ key, state }) =>
      failed.has(key) ||
      kept.has(key) ||
      (matchesSearch(key, search) && (filter === "all" || state === filter)),
  );
  const shownKeys = new Set(shown.map(({ key }) => key));
  const chosen = features.filter(({ key }) => selected.has(key));
  const shownChosen = shown.filter(({ key }) => selected.has(key)).length;

  const select = (keys: ReadonlyArray<FeatureKey>, on: boolean) => {
    const next = new Set(selected);
    for (const key of keys) {
      if (on) {
        next.add(key);
      } else {
        next.delete(key);
      }
    }
    setSelected(next);
    setDismissed(answer);
  };

  const searchFor = (next: string) => {
    setSearch(next);
    setKept(new Set());
  };

  const showState = (next: StateFilter) => {
    setFilter(next);
    setKept(new Set());
  };

  const markFailed = useCallback((key: FeatureKey, hasFailed: boolean) => {
    setFailed((before) => {
      if (before.has(key) === hasFailed) {
        return before;
      }
      const next = new Set(before);
      if (hasFailed) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  }, []);

  // For a button that goes away when pressed: the focus moves to the areas, not to the page's top.
  const focusAreas = () => areasRef.current?.focus({ preventScroll: true });

  const barShown = chosen.length > 0;
  const footHolds = barShown && result ? "both" : barShown || result ? "one" : "none";

  const setStates = (changing: ReadonlyArray<AdminFeatureDto>, state: FeatureState) => {
    const changes: Array<StateChange> = changing.map((feature) => ({
      key: feature.key,
      version: versionOf(feature),
    }));
    void bulk.submit(
      { intent: "setStates", state, changes: JSON.stringify(changes) },
      { method: "POST", action: ROLLOUT_ACTION },
    );
  };

  const countIn = (state: FeatureState) => features.filter((f) => f.state === state).length;

  return (
    <div className={flagList()}>
      <TableToolbar searchLabel="Search areas" searchValue={search} onSearchChange={searchFor}>
        <SegmentedControl<StateFilter>
          legend="Show"
          options={[
            { value: "all", label: `All ${features.length}` },
            ...FEATURE_STATES.map((state) => ({
              value: state,
              label: `${STATE_LABEL[state]} ${countIn(state)}`,
            })),
          ]}
          value={filter}
          onValueChange={showState}
        />
      </TableToolbar>

      <Card grain="standard" padding="md">
        <section
          aria-label="Areas and their states"
          className={flagAreas({ foot: footHolds })}
          ref={areasRef}
          tabIndex={-1}
        >
          {shown.length > 0 ? (
            <div className={flagListHead()}>
              <Checkbox
                checked={shownChosen === shown.length}
                indeterminate={shownChosen > 0 && shownChosen < shown.length}
                label={filter === "all" && search.trim() === "" ? "Select all" : "Select all shown"}
                onChange={(event) =>
                  select(
                    shown.map(({ key }) => key),
                    event.target.checked,
                  )
                }
              />
              <output className={flagShownCount()}>{countAreas(shown.length)}</output>
            </div>
          ) : (
            <div className={flagEmpty()}>
              <output>No areas match.</output>
              <Button
                size="sm"
                type="button"
                variant="outline"
                onClick={() => {
                  focusAreas();
                  setSearch("");
                  showState("all");
                }}
              >
                Show all areas
              </Button>
            </div>
          )}
          {/* Rows out of the search or filter are hidden, not removed: a save under way still shows its
            result, and a step half typed is kept. */}
          <ul aria-label="Areas" hidden={shown.length === 0} className={flagRows()}>
            {features.map((feature) => (
              <FeatureFlagRow
                busy={saving}
                feature={feature}
                hidden={!shownKeys.has(feature.key)}
                key={feature.key}
                open={openKey === feature.key}
                selected={selected.has(feature.key)}
                signInAgain={signInAgain}
                today={today}
                onOpenChange={(open) => setOpenKey(open ? feature.key : null)}
                onSelectedChange={(on) => select([feature.key], on)}
                onStateFailed={markFailed}
                onStateChange={() => setKept(new Set(kept).add(feature.key))}
              />
            ))}
          </ul>
        </section>
      </Card>

      <div className={flagFoot()}>
        {result ? (
          <div className={flagResult()} ref={resultRef} tabIndex={-1}>
            <InlineAlert
              action={result.error === signInAgain.message ? signInAgain.action : undefined}
              dismissLabel="Close"
              tone={result.success ? "positive" : "danger"}
              onDismiss={() => {
                focusAreas();
                setDismissed(answer);
              }}
            >
              {resultLines(result).join(" ")}
            </InlineAlert>
          </div>
        ) : null}
        {barShown ? (
          <BulkStateBar
            hiddenCount={chosen.length - shownChosen}
            pending={saving || rowSaving}
            selected={chosen}
            onClear={() => {
              focusAreas();
              setSelected(new Set());
            }}
            onSetState={setStates}
          />
        ) : null}
      </div>
    </div>
  );
};
