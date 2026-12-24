import { StyleSheet } from "react-native";
import { paperHeightAt, paperWidthIn } from "../../illustrations/setUpPapers";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Room } from "../../theme/useRoom";

const ROW_MIN = 176;
const LABEL = 44;
const WORDS = { size: 14, line: 21, perLetter: 0.52 };
const TALL_FROM = 440;
const PAD = 16;

export type Stop = "file" | "app" | "flump";
interface PlacedStop {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly art: number;
  readonly artHeight: number;
}
export interface RouteLayout {
  readonly tall: boolean;
  readonly stops: Readonly<Record<Stop, PlacedStop>>;
}

const LABEL_WIDTH = 128;

const placed = (centre: number, top: number, art: number, artHeight: number, room: Room) => {
  const width = Math.min(Math.max(art, LABEL_WIDTH), room.width / 2);
  return {
    left: Math.min(Math.max(centre - width / 2, 0), room.width - width),
    top,
    width,
    art,
    artHeight,
  };
};

const stopWidth = ({ width, height }: Room) =>
  height >= TALL_FROM ? Math.min(LABEL_WIDTH, width / 2) : width / 3;

export function labelHeight(
  room: Room,
  stops: ReadonlyArray<ReadonlyArray<string>>,
  textScale: number,
): number {
  const scale = Math.max(textScale, 1);
  const letters = stopWidth(room) / (WORDS.size * WORDS.perLetter * scale);
  const extraLines = stops.map((words) =>
    words.reduce((sum, { length }) => sum + Math.ceil(length / letters) - 1, 0),
  );
  return (LABEL + Math.max(...extraLines) * WORDS.line) * scale;
}

export const rowMinHeight = (label: number) => ROW_MIN - LABEL + label;

export function routeLayout(room: Room, label: number): RouteLayout {
  const { width, height } = room;
  if (height >= TALL_FROM) {
    const file = Math.min(width * 0.46, height * 0.42);
    const orb = Math.min(width * 0.38, height * 0.3);
    const check = Math.min(width * 0.34, height * 0.3);
    const checkHeight = paperHeightAt("check", check);
    return {
      tall: true,
      stops: {
        file: placed(PAD + file / 2, PAD, file, paperHeightAt("figures", file), room),
        app: placed(width / 2, (height - orb) / 2 - label / 4, orb, orb, room),
        flump: placed(
          width - PAD - check / 2,
          height - PAD - label - checkHeight,
          check,
          checkHeight,
          room,
        ),
      },
    };
  }
  const column = width / 3;
  const art = { width: column - PAD * 2, height: height - label - PAD * 2 };
  const middle = PAD + art.height / 2;
  const file = paperWidthIn("figures", art);
  const orb = Math.min(art.width, art.height);
  const check = paperWidthIn("check", art);
  const row = (index: number, size: number, tall: number) => ({
    ...placed(column * (index + 0.5), middle - tall / 2, size, tall, room),
    left: column * index,
    width: column,
    artHeight: tall + (art.height - tall) / 2,
  });
  return {
    tall: false,
    stops: {
      file: row(0, file, paperHeightAt("figures", file)),
      app: row(1, orb, orb),
      flump: row(2, check, paperHeightAt("check", check)),
    },
  };
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: { flexGrow: 1 },
    stage: { flexGrow: 1, minHeight: ROW_MIN },
    stop: { position: "absolute", alignItems: "center" },
    centred: { textAlign: "center" },
    arrow: { position: "absolute" },
    list: { gap: theme.spacing["3"], padding: theme.spacing["4"] },
  });
