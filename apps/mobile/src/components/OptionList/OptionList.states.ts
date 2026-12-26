import { appColours, MINT_SWATCH } from "@flump/tokens/app-colours";
import type { OptionListProps } from "./OptionList";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const optionListStates = {
  theme: {
    label: "Colour theme",
    hint: "System follows your phone's setting.",
    options: [
      { value: "system", label: "System" },
      { value: "light", label: "Light" },
      { value: "dark", label: "Dark" },
    ],
    value: "system",
    onChange: noop,
  },
  days: {
    label: "Check-in day",
    options: [
      { value: "1", label: "1st" },
      { value: "2", label: "2nd" },
      { value: "3", label: "3rd" },
    ],
    value: "2",
    onChange: noop,
  },
  colours: {
    label: "Colour",
    options: [
      { value: "mint", label: "Mint", swatch: MINT_SWATCH[1] },
      { value: "sky", label: "Sky", swatch: appColours.sky.swatch[1], disabled: true },
    ],
    value: "mint",
    onChange: noop,
  },
  saving: {
    label: "Check-in day",
    options: [
      { value: "1", label: "1st" },
      { value: "2", label: "2nd" },
    ],
    value: "1",
    busy: true,
    onChange: noop,
  },
  /** Nothing can be saved (offline): every option off, the choice shown as it was. */
  disabled: {
    label: "Check-in day",
    options: [
      { value: "1", label: "1st" },
      { value: "2", label: "2nd" },
    ],
    value: "2",
    disabled: true,
    onChange: noop,
  },
  /** Segmented: the mortgage page's property type, web's segmented tabs. */
  segmented: {
    label: "Property type",
    options: [
      { value: "residential", label: "Residential" },
      { value: "btl", label: "Buy to let" },
    ],
    value: "residential",
    variant: "segmented",
    labelHidden: true,
    onChange: noop,
  },
  /** Three segments, the last drawn short and read out in full: the work log's sections. */
  segmentedThree: {
    label: "Invoicing sections",
    options: [
      { value: "work-log", label: "Work log" },
      { value: "invoices", label: "Invoices (4)" },
      { value: "settings", label: "Invoicing settings", shortLabel: "Settings" },
    ],
    value: "work-log",
    variant: "segmented",
    labelHidden: true,
    onChange: noop,
  },
  /** Each segment with a line under its name: how someone earns. */
  segmentedLines: {
    label: "How you earn",
    options: [
      { value: "PAYE", label: "Employed", description: "Paid through PAYE" },
      { value: "SELF_EMPLOYED", label: "Self-employed", description: "You pay tax yourself" },
    ],
    value: "PAYE",
    variant: "segmented",
    onChange: noop,
  },
  pills: {
    label: "Where do you pay tax?",
    options: [
      { value: "ENGLAND", label: "England" },
      { value: "WALES", label: "Wales" },
      { value: "SCOTLAND", label: "Scotland" },
      { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
    ],
    value: "ENGLAND",
    variant: "pills",
    onChange: noop,
  },
  stamps: {
    label: "Your housing",
    options: [
      { value: "renting", label: "Renting", tile: { name: "building-2", tone: "sky" } },
      { value: "mortgage", label: "Paying a mortgage", tile: { name: "house", tone: "teal" } },
    ],
    value: "renting",
    variant: "stamps",
    onChange: noop,
  },
} satisfies Record<string, OptionListProps<string>>;
