import type { HomeSectionsSheetProps } from "./HomeSectionsSheet";

const saved = () => Promise.resolve(true);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeSectionsSheetStates = {
  chosen: {
    visible: true,
    listed: ["debt", "savings", "pension", "budget"],
    chosen: ["savings", "pension"],
    shown: ["savings"],
    orderIsDefault: false,
    onToggle: () => undefined,
    onMove: saved,
    onResetOrder: saved,
    onClose: () => undefined,
  },
  notSaved: {
    visible: true,
    listed: ["savings", "budget"],
    chosen: ["savings"],
    shown: ["savings"],
    orderIsDefault: true,
    error: "We could not save that change. Your dashboard is unchanged. Try again.",
    onToggle: () => undefined,
    onMove: saved,
    onResetOrder: saved,
    onClose: () => undefined,
  },
} satisfies Record<string, HomeSectionsSheetProps>;
