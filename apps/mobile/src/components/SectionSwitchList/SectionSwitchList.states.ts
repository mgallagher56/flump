import { SECTION_SWITCH_KEYS } from "@flump/api-contract";
import type { SectionSwitchListProps } from "./SectionSwitchList";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sectionSwitchListStates = {
  /** The tour's starting place: all four, all off. */
  allOff: { switches: SECTION_SWITCH_KEYS, isOn: () => false, onChange: noop, testID: "switches" },
  /** Settings with Property and mortgage on (a default) and a save on its way for invoicing. */
  saving: {
    switches: SECTION_SWITCH_KEYS,
    isOn: (key) => key === "mortgage",
    onChange: noop,
    busyKey: "invoicing",
    testID: "switches",
  },
  /** Self-employed work not open yet: three switches. */
  someClosed: {
    switches: ["tax", "mortgage", "landlord"],
    isOn: () => false,
    onChange: noop,
    testID: "switches",
  },
  disabled: {
    switches: SECTION_SWITCH_KEYS,
    isOn: () => true,
    onChange: noop,
    disabled: true,
    testID: "switches",
  },
} satisfies Record<string, SectionSwitchListProps>;
