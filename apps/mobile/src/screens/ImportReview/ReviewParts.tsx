import { NOTHING_TO_REVIEW } from "@flump/copy/importReview";
import { importStatusName } from "@flump/copy/imports";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { createContext, useContext, useEffect, useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { HostInstance } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { DiscardImport } from "../../components/DiscardImport/DiscardImport";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenProps } from "../../components/Screen/Screen";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Text } from "../../components/Text/Text";
import { statusTone } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./ReviewParts.styles";

/** Under the stack header, which pads the top. */
const REVIEW_EDGES = ["right", "bottom", "left"] as const;

export interface ReviewInSetUp {
  readonly header: ReactNode;
  readonly backdrop?: ReactNode;
  readonly edges?: ReadonlyArray<Edge>;
  readonly title: string;
  readonly description: string;
}

export const ReviewInSetUpContext = createContext<ReviewInSetUp | null>(null);

export function ReviewScreen(props: Pick<ScreenProps, "children" | "scroll" | "testID">) {
  const setUp = useContext(ReviewInSetUpContext);
  return setUp ? (
    <Screen edges={setUp.edges} header={setUp.header} backdrop={setUp.backdrop} {...props} />
  ) : (
    <Screen edges={REVIEW_EDGES} {...props} />
  );
}

/** How many list items are drawn before the first scroll. */
export const INITIAL_ITEMS = 20;

/** `set` with `key` put in or taken out. */
export const toggled = (set: ReadonlySet<string>, key: string): Set<string> => {
  const next = new Set(set);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
};

/** The page's title and the import's status, as web's `PageHeader` with its badge. */
export function ReviewHeading({
  title,
  batch,
  headingRef,
}: {
  title: string;
  batch: ImportBatch;
  headingRef?: Ref<HostInstance>;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const inSetUp = useContext(ReviewInSetUpContext) !== null;
  return (
    <View style={styles.heading}>
      <Text
        ref={headingRef}
        accessibilityRole="header"
        textStyle={inSetUp ? "pageTitle" : "heading.lg"}
        style={styles.title}
      >
        {title}
      </Text>
      {inSetUp ? null : (
        <StatusBadge
          label={importStatusName(batch)}
          tone={statusTone(batch)}
          testID="import-status"
        />
      )}
    </View>
  );
}

/** A review none of whose rows can be saved: all there is to do is discard it. */
export function NothingToReview({
  title,
  batch,
  headingRef,
  onDiscard,
}: {
  title: string;
  batch: ImportBatch;
  headingRef?: Ref<HostInstance>;
  onDiscard: () => Promise<void>;
}) {
  return (
    <ReviewScreen testID="import-review">
      <ReviewHeading title={title} batch={batch} headingRef={headingRef} />
      <EmptyState
        title={NOTHING_TO_REVIEW.title}
        description={NOTHING_TO_REVIEW.body}
        testID="import-empty"
      />
      <DiscardImport onDiscard={onDiscard} />
    </ReviewScreen>
  );
}

/**
 * Said aloud when a save or an undo has just finished, as web moves focus to the outcome line.
 * Android reads the line's live region; iOS reads this announcement. Never on opening an import
 * that was already saved.
 */
export function useAnnounceAfterAction(sentence: string, acted: boolean) {
  useEffect(() => {
    if (acted && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(sentence);
    }
  }, [acted, sentence]);
}
