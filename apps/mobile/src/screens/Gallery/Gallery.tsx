import { useEffect, useMemo, useState } from "react";
import { BackHandler, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { ThemeProvider, useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Gallery.styles";
import { GALLERY } from "./galleryEntries";
import type { GalleryEntry } from "./galleryEntries";

/** The three ways each component is shown: each theme, and 200% text (plan section 6). */
export const PANELS = [
  { title: "Light", scheme: "light", textScale: 1 },
  { title: "Dark", scheme: "dark", textScale: 1 },
  { title: "200% text", scheme: "light", textScale: 2 },
] as const;

function Panel({ entry, panel }: { entry: GalleryEntry; panel: (typeof PANELS)[number] }) {
  return (
    <ThemeProvider scheme={panel.scheme} textScale={panel.textScale}>
      <PanelBody entry={entry} title={panel.title} />
    </ThemeProvider>
  );
}

function PanelBody({ entry, title }: { entry: GalleryEntry; title: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.panel}>
      <Text textStyle="label.md" color="secondary">
        {`${entry.component}, ${title}`}
      </Text>
      {entry.states.map((state) => (
        <View key={state.name} style={styles.state}>
          <Text textStyle="label.sm" color="muted">
            {state.name}
          </Text>
          {state.textScale === undefined ? (
            state.render()
          ) : (
            <ThemeProvider scheme={theme.scheme} textScale={state.textScale}>
              {state.render()}
            </ThemeProvider>
          )}
        </View>
      ))}
    </View>
  );
}

/** One component in every named state, in each panel. */
export function GalleryComponent({ entry }: { entry: GalleryEntry }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {entry.component}
      </Text>
      {PANELS.map((panel) => (
        <Panel key={panel.title} entry={entry} panel={panel} />
      ))}
    </View>
  );
}

const BY_NAME = [...GALLERY].sort((a, b) => a.component.localeCompare(b.component));

/**
 * Dev only (left out of production builds). Every component in every named state, in light, in
 * dark and at 200% text, in place of Storybook for the app. A list of the components, then one at a
 * time: all of them at once is about 89,000 views, which ran the phone out of memory (23 Dec 2026).
 */
export function Gallery() {
  const [open, setOpen] = useState<GalleryEntry | null>(null);
  // Android's back goes to the list first.
  useEffect(() => {
    if (!open) {
      return;
    }
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setOpen(null);
      return true;
    });
    return () => subscription.remove();
  }, [open]);
  return (
    // A new page each way, so a component opens at its top however far down the list it was.
    <Screen key={open?.component ?? "list"} edges={["right", "bottom", "left"]}>
      {open ? (
        <>
          <Button label="All components" variant="link" onPress={() => setOpen(null)} />
          <GalleryComponent entry={open} />
        </>
      ) : (
        <>
          <Text accessibilityRole="header" textStyle="heading.md">
            Component gallery
          </Text>
          {BY_NAME.map((entry) => (
            <Button
              key={entry.component}
              label={entry.component}
              variant="link"
              onPress={() => setOpen(entry)}
            />
          ))}
        </>
      )}
    </Screen>
  );
}
