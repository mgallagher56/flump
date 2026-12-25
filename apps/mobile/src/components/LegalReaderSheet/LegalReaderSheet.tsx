import type { LegalDocumentKey, LegalDocumentResponse, LegalTextRun } from "@flump/api-contract";
import { legalPage } from "@flump/business-details/legal-pages";
import { LEGAL_READER, TERMS_ROWS } from "@flump/copy/terms";
import { useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { Linking, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TRY_AGAIN } from "../../copy/auth";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { focusScreenReader } from "../../device/focusScreenReader";
import { sitePage } from "../../navigation/sitePage";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { ButtonsFillContext } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Icon } from "../Icon/Icon";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Pressable } from "../Pressable/Pressable";
import { Screen } from "../Screen/Screen";
import type { ScreenHandle } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./LegalReaderSheet.styles";
import { useLegalDocument } from "./useLegalDocument";

export interface LegalReaderSheetProps {
  /** The document to show; null closes the sheet. */
  document: LegalDocumentKey | null;
  /** The website, for the pages the app does not hold. */
  marketingOrigin: string;
  onClose: () => void;
}

/** A place in one of the two documents, from an address such as `/privacy#rights`. */
interface Place {
  readonly key: LegalDocumentKey;
  readonly section: string | undefined;
}

function placeOf(link: string): Place | null {
  const [path, section] = link.split("#");
  for (const key of ["terms", "privacy"] as const) {
    if (legalPage(key).path === path) {
      return { key, section };
    }
  }
  return null;
}

type Styles = ReturnType<typeof createStyles>;

function Line({
  runs,
  heading = false,
  quiet = false,
  styles,
  onLink,
}: {
  runs: ReadonlyArray<LegalTextRun>;
  heading?: boolean;
  quiet?: boolean;
  styles: Styles;
  onLink: (link: string) => void;
}) {
  const textStyle = heading ? "heading.sm" : "body.md";
  return (
    <Text
      accessibilityRole={heading ? "header" : undefined}
      textStyle={textStyle}
      color={heading ? "primary" : quiet ? "muted" : "secondary"}
      style={styles.line}
      tabular
    >
      {/* A line's stretches never move, so their place in it is a stable key. */}
      {runs.map(({ text, strong, link }, i) =>
        link ? (
          <Text
            key={i}
            accessibilityRole="link"
            textStyle={textStyle}
            style={styles.link}
            onPress={() => onLink(link)}
          >
            {text}
          </Text>
        ) : strong ? (
          <Text key={i} textStyle={textStyle} style={styles.strong}>
            {text}
          </Text>
        ) : (
          text
        ),
      )}
    </Text>
  );
}

function Words({
  document,
  styles,
  onLink,
  onSectionAt,
}: {
  document: LegalDocumentResponse;
  styles: Styles;
  onLink: (link: string) => void;
  onSectionAt: (id: string, y: number) => void;
}) {
  return (
    <>
      <Text color="secondary">{document.intro}</Text>
      {document.sections.map((section) => (
        <View
          key={section.id}
          style={styles.section}
          testID={`legal-section-${section.id}`}
          onLayout={(event) => onSectionAt(section.id, event.nativeEvent.layout.y)}
        >
          <Text accessibilityRole="header" textStyle="heading.md">
            {section.title}
          </Text>
          {section.blocks.map((block, b) =>
            block.lines.map((runs, i) => {
              const line = (
                <Line
                  key={`${b}-${i}`}
                  runs={runs}
                  heading={block.kind === "heading"}
                  quiet={block.kind === "history"}
                  styles={styles}
                  onLink={onLink}
                />
              );
              return block.kind === "list" ? (
                <View key={`${b}-${i}`} style={styles.point}>
                  <Text
                    color="secondary"
                    importantForAccessibility="no"
                    accessibilityElementsHidden
                  >
                    {"\u2022"}
                  </Text>
                  {line}
                </View>
              ) : (
                line
              );
            }),
          )}
        </View>
      ))}
    </>
  );
}

function Reader({
  start,
  title,
  marketingOrigin,
  onClose,
}: {
  start: LegalDocumentKey;
  title: RefObject<TextRef | null>;
  marketingOrigin: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [key, setKey] = useState(start);
  const { document, failed, reload } = useLegalDocument(key);
  const page = legalPage(key);
  const screen = useRef<ScreenHandle>(null);
  const sections = useRef(new Map<string, number>());
  /** The section a link asked for in a document still to be laid out. */
  const wanted = useRef<string | undefined>(undefined);

  useAnnounceOnIos(document || failed ? null : LEGAL_READER.loading);

  const scrollTo = (y: number) => screen.current?.scrollTo(y);
  const onLink = (link: string) => {
    const place = placeOf(link);
    if (!place) {
      if (link.startsWith("/")) {
        void Linking.openURL(sitePage(marketingOrigin, link));
      } else if (/^(https:\/\/|mailto:)/.test(link)) {
        void Linking.openURL(link);
      }
      return;
    }
    if (place.key === key) {
      scrollTo((place.section && sections.current.get(place.section)) || 0);
      return;
    }
    sections.current.clear();
    wanted.current = place.section;
    setKey(place.key);
    screen.current?.scrollToTop();
    focusScreenReader(title.current);
  };
  const onSectionAt = (id: string, y: number) => {
    sections.current.set(id, y);
    if (wanted.current === id) {
      wanted.current = undefined;
      scrollTo(y);
    }
  };

  return (
    <View style={styles.page}>
      <Screen
        sheet
        edges={["top", "left", "right"]}
        ref={screen}
        testID={`legal-reader-${key}`}
        header={
          <View style={styles.header}>
            <View style={styles.title}>
              <Text ref={title} accessibilityRole="header" textStyle="heading.lg">
                {page.title}
              </Text>
              {document ? (
                <Text textStyle="body.sm" color="muted" tabular testID="legal-reader-version">
                  {TERMS_ROWS.version(document)}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityLabel={LEGAL_READER.close}
              style={({ pressed }) => [styles.close, pressed ? styles.closePressed : null]}
              testID="legal-reader-close"
              onPress={onClose}
            >
              <Icon name="x" />
            </Pressable>
          </View>
        }
      >
        {document ? (
          <>
            <Text textStyle="body.sm" color="muted">
              {document.reviewNote}
            </Text>
            <Words document={document} styles={styles} onLink={onLink} onSectionAt={onSectionAt} />
          </>
        ) : failed ? (
          <>
            <InlineAlert
              haptic={false}
              message={LEGAL_READER.loadFailed}
              testID="legal-reader-failed"
            />
            <Button
              label={TRY_AGAIN}
              variant="secondary"
              testID="legal-reader-retry"
              onPress={() => {
                // The button goes with the message, so a screen reader starts again from the title.
                focusScreenReader(title.current);
                reload();
              }}
            />
            <Button
              label={LEGAL_READER.website}
              variant="link"
              accessibilityRole="link"
              testID="legal-reader-website"
              onPress={() => void Linking.openURL(sitePage(marketingOrigin, page.path))}
            />
          </>
        ) : (
          <Text color="secondary" accessibilityLiveRegion="polite" testID="legal-reader-loading">
            {LEGAL_READER.loading}
          </Text>
        )}
      </Screen>
      <SafeAreaView edges={["bottom", "left", "right"]} style={styles.foot}>
        <ButtonsFillContext value>
          <Button
            label={LEGAL_READER.done}
            size="lg"
            testID="legal-reader-done"
            onPress={onClose}
          />
        </ButtonsFillContext>
      </SafeAreaView>
    </View>
  );
}

/**
 * The terms of use or the privacy notice, read inside the app: its title and version stay at the
 * top and Done at the bottom while the words scroll. The words come from our servers, the same as
 * the website's page, so an app installed long ago still shows today's. A link from one document to
 * the other, or to a section, stays in the sheet; any other link opens in the browser.
 */
export function LegalReaderSheet({ document, marketingOrigin, onClose }: LegalReaderSheetProps) {
  const title = useRef<TextRef>(null);
  const { system, chosen } = useMotionPreference();
  return (
    <SheetModal
      looking
      visible={document !== null}
      animationType={system || chosen ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onShow={() => focusScreenReader(title.current)}
      testID="legal-reader"
    >
      {document ? (
        <Reader
          start={document}
          title={title}
          marketingOrigin={marketingOrigin}
          onClose={onClose}
        />
      ) : null}
    </SheetModal>
  );
}
