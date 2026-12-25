import { homeChartChoices, newHomeChart } from "@flump/api-contract";
import type { HomeChart, HomeChartsChange, HomeChartType } from "@flump/api-contract";
import { HOME_CHART_NAMES, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData } from "@flump/finance-engine/home-charts";
import { randomUUID } from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { AddChartList } from "../../components/AddChartList/AddChartList";
import { BottomSheet } from "../../components/BottomSheet/BottomSheet";
import { Button } from "../../components/Button/Button";
import { ChartEditor } from "../../components/ChartEditor/ChartEditor";
import { HomeChartCard } from "../../components/HomeChartCard/HomeChartCard";
import { PageGrid } from "../../components/PageGrid/PageGrid";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Text } from "../../components/Text/Text";
import type { AppProfile } from "../../data/profile";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useHomeChartData } from "../../features/home/useHomeChartData";
import type { HomeChartInputs } from "../../features/home/useHomeChartData";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { createStyles } from "./HomeCharts.styles";

export interface HomeChartsProps extends Omit<HomeChartInputs, "profileVersion"> {
  profile: AppProfile;
  saves: ProfileSaves;
  /** Home already carries its one projection notice for its cards. */
  pageHasNotice: boolean;
  onOpenPlan: () => void;
}

/** The charts under Home's cards, once the figures only they need have been read. */
export function HomeCharts({
  profile,
  saves,
  pageHasNotice,
  onOpenPlan,
  ...inputs
}: HomeChartsProps) {
  const { data, plan } = useHomeChartData({
    ...inputs,
    profileVersion: profile.updatedAt ?? null,
  });
  return data ? (
    <ChartsSection
      data={data}
      plan={plan}
      canSave={!inputs.offline && plan !== null}
      profile={profile}
      saves={saves}
      pageHasNotice={pageHasNotice}
      onOpenPlan={onOpenPlan}
    />
  ) : null;
}

type Step =
  | { kind: "options"; chart: HomeChart }
  | { kind: "add" }
  | { kind: "edit"; chart: HomeChart; isNew: boolean };

/** Two half-width charts share a row from this width, as Home's cards do. */
const PAIR_FROM = 520;

function ChartsSection({
  data,
  plan,
  canSave,
  profile,
  saves,
  pageHasNotice,
  onOpenPlan,
}: Pick<HomeChartsProps, "profile" | "saves" | "pageHasNotice" | "onOpenPlan"> & {
  data: HomeChartData;
  plan: boolean | null;
  canSave: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { contentWidth } = usePageLayout();
  const pairs = contentWidth / useTextScale() >= PAIR_FROM;
  // One sheet for every step: iOS does not open a second while the first is closing.
  const [step, setStep] = useState<Step>({ kind: "add" });
  const [open, setOpen] = useState(false);
  // Where the last failure is shown: once, on the sheet it was made in or on the page.
  const [failedIn, setFailedIn] = useState<"sheet" | "page" | null>(null);
  // The step as it was opened, or null with the sheet closed: a save that ends late finds out here
  // whether its own step is still up.
  const view = useRef<Step | null>(null);
  const show = (next: Step) => {
    view.current = next;
    setStep(next);
    setOpen(true);
    setFailedIn((place) => (place === "sheet" ? null : place));
  };
  const close = () => {
    view.current = null;
    setOpen(false);
    setFailedIn((place) => (place === "sheet" ? null : place));
  };
  // The button pressed has gone with its chart, so the section's heading takes its place.
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const toHeading = useRef(false);
  const onSheetGone = () => {
    if (toHeading.current) {
      toHeading.current = false;
      focusScreenReader(heading.current);
    }
  };
  // iOS says when the sheet has gone, and drops a focus asked for before that. Android does not.
  useEffect(() => {
    if (!open && Platform.OS === "android" && toHeading.current) {
      toHeading.current = false;
      focusScreenReader(heading.current);
    }
  }, [open]);

  // With the plan not known (offline, or its read failed) the person's own list still shows.
  const canCustomise = plan ?? true;
  const choices = homeChartChoices(
    { ...profile, ...saves.pending },
    canCustomise,
    (chart) => selectHomeChart(chart, data).kind !== "empty",
  );
  const { charts } = choices;
  if (charts.length === 0 && !(choices.isEmptied && canSave)) {
    return null;
  }

  const drawn = charts.map((chart) => ({ chart, figures: selectHomeChart(chart, data) }));
  const showsEstimate = drawn.some(({ chart, figures }) => homeChartWords(chart, figures)?.badge);
  const busy = saves.busy.has("homeCharts");
  const error = saves.errors.homeCharts;

  /** The chart whose options are open was taken off elsewhere. */
  const isGone = step.kind === "options" && !charts.some(({ id }) => id === step.chart.id);
  const sheetOpen = open && !isGone;

  /** Saves a change, then says what it did: a screen reader cannot see the cards move. */
  const save = async (change: HomeChartsChange, said: string): Promise<boolean> => {
    const made = view.current;
    setFailedIn(null);
    const saved = await saves.save("homeCharts", change, HOME_CHARTS.saveFailed, { online: true });
    if (saved) {
      AccessibilityInfo.announceForAccessibility(said);
    } else {
      setFailedIn(made && view.current === made ? "sheet" : "page");
    }
    return saved && view.current === made;
  };
  const saveEdit = async ({ chart, isNew }: Extract<Step, { kind: "edit" }>) => {
    const { name } = HOME_CHART_NAMES[chart.type];
    // False too once the person has moved on to another step: that one stays up.
    if (
      await save(
        isNew ? choices.add(chart) : choices.change(chart),
        isNew ? HOME_CHARTS.added(name) : HOME_CHARTS.changed(name),
      )
    ) {
      close();
    }
  };
  const pick = (type: HomeChartType) => {
    if (canCustomise) {
      show({ kind: "edit", chart: newHomeChart(type, randomUUID()), isNew: true });
      return;
    }
    close();
    void save(
      choices.add(newHomeChart(type, type)),
      HOME_CHARTS.added(HOME_CHART_NAMES[type].name),
    );
  };

  return (
    <View style={styles.base} testID="home-charts">
      <Text ref={heading} accessibilityRole="header" textStyle="heading.md">
        {HOME_CHARTS.heading}
      </Text>
      <SaveFailure
        message={failedIn === "page" || (failedIn && isGone) ? error : null}
        testID="home-charts-error"
      />
      {charts.length === 0 ? (
        <Text color="secondary">{HOME_CHARTS.noneShown}</Text>
      ) : (
        <PageGrid pairFrom={PAIR_FROM} testID="home-charts-grid">
          {drawn.map(({ chart, figures }) => (
            <PageGrid.Item key={chart.id} span={chart.width === "full" ? "full" : undefined}>
              <HomeChartCard
                chart={chart}
                figures={figures}
                onOptions={canSave ? () => show({ kind: "options", chart }) : undefined}
              />
            </PageGrid.Item>
          ))}
        </PageGrid>
      )}
      {canSave ? (
        <View style={styles.foot}>
          {charts.length === 0 ? (
            <Button
              label={HOME_CHARTS.bringBack}
              variant="ghost"
              size="sm"
              pending={busy}
              testID="home-charts-bring-back"
              onPress={() => {
                focusScreenReader(heading.current);
                void save(choices.bringBack(), HOME_CHARTS.broughtBack);
              }}
            />
          ) : null}
          <Button
            label={HOME_CHARTS.add}
            icon="plus"
            variant="ghost"
            size="sm"
            testID="home-charts-add"
            onPress={() => show({ kind: "add" })}
          />
        </View>
      ) : null}
      {showsEstimate && !pageHasNotice ? (
        <ProjectionNotice testID="home-charts-projection-notice" />
      ) : null}
      <BottomSheet
        visible={sheetOpen}
        step={step.kind === "add" ? "add" : `${step.kind}-${step.chart.id}`}
        isForm={step.kind === "edit"}
        title={step.kind === "add" ? HOME_CHARTS.add : HOME_CHART_NAMES[step.chart.type].name}
        notice={
          <SaveFailure
            message={failedIn === "sheet" ? error : null}
            testID="home-charts-sheet-error"
          />
        }
        foot={
          step.kind === "edit" ? (
            <EditorFoot
              isNew={step.isNew}
              saving={busy}
              onCancel={close}
              onSave={() => void saveEdit(step)}
            />
          ) : undefined
        }
        testID="home-charts-sheet"
        onDismiss={onSheetGone}
        onClose={close}
      >
        {step.kind === "options" ? (
          <ChartOptions
            place={charts.findIndex(({ id }) => id === step.chart.id)}
            of={charts.length}
            busy={busy}
            onChange={() =>
              show(
                canCustomise
                  ? {
                      kind: "edit",
                      chart: charts.find(({ id }) => id === step.chart.id) ?? step.chart,
                      isNew: false,
                    }
                  : { kind: "add" },
              )
            }
            onMove={(offset, place) => {
              const { name } = HOME_CHART_NAMES[step.chart.type];
              void save(
                choices.move(step.chart.id, offset),
                HOME_CHARTS.moved(name, place, charts.length),
              );
            }}
            onTakeOff={() => {
              const { name } = HOME_CHART_NAMES[step.chart.type];
              toHeading.current = true;
              close();
              void save(choices.takeOff(step.chart.id), HOME_CHARTS.taken(name, charts.length - 1));
            }}
          />
        ) : step.kind === "add" ? (
          <AddChartList
            data={data}
            onHome={choices.onHome}
            canAdd={choices.canAdd}
            isFull={choices.isFull}
            needsPlus={!canCustomise}
            onPick={pick}
            onOpenPlan={() => {
              close();
              onOpenPlan();
            }}
          />
        ) : (
          <ChartEditor
            chart={step.chart}
            data={data}
            offersWidth={pairs}
            onEdit={(chart) => setStep({ ...step, chart })}
          />
        )}
      </BottomSheet>
    </View>
  );
}

/** What can be done with one chart. A move saves at once and leaves the sheet up for the next. */
function ChartOptions({
  place,
  of,
  busy,
  onChange,
  onMove,
  onTakeOff,
}: {
  /** The chart's place on Home, from 0. */
  place: number;
  of: number;
  busy: boolean;
  onChange: () => void;
  /** `place` is where the chart then stands, from 1. */
  onMove: (offset: -1 | 1, place: number) => void;
  onTakeOff: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.actions}>
      <Button
        label={HOME_CHARTS.change}
        icon="sliders-horizontal"
        variant="outline"
        testID="home-chart-change"
        onPress={onChange}
      />
      <Button
        label={HOME_CHARTS.moveUp}
        icon="chevron-up"
        variant="outline"
        disabled={place <= 0 || busy}
        testID="home-chart-up"
        onPress={() => onMove(-1, place)}
      />
      <Button
        label={HOME_CHARTS.moveDown}
        icon="chevron-down"
        variant="outline"
        disabled={place >= of - 1 || busy}
        testID="home-chart-down"
        onPress={() => onMove(1, place + 2)}
      />
      <Button
        label={HOME_CHARTS.takeOff}
        icon="eye-off"
        variant="outline"
        disabled={busy}
        testID="home-chart-take-off"
        onPress={onTakeOff}
      />
    </View>
  );
}

function EditorFoot({
  isNew,
  saving,
  onCancel,
  onSave,
}: {
  isNew: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.actions}>
      <Button
        label={isNew ? HOME_CHARTS.addToHome : HOME_CHARTS.save}
        pending={saving}
        testID="chart-editor-save"
        onPress={onSave}
      />
      <Button
        label={HOME_CHARTS.cancel}
        variant="ghost"
        disabled={saving}
        testID="chart-editor-cancel"
        onPress={onCancel}
      />
    </View>
  );
}
