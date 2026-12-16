import type { BtlOverviewProps } from "./BtlOverview";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const btlOverviewStates = {
  /** One flat with rent linked: 13,800 a year over 230,000 is 6%. */
  withYield: {
    properties: [{ id: "p1", name: "Flat 2", yieldPct: 6 }],
    onManage: noop,
  },
  /** Two properties, one with no linked rent: its yield is left out and web's prompt shows. */
  someWithoutRent: {
    properties: [
      { id: "p1", name: "Flat 2", yieldPct: 6 },
      { id: "p2", name: "Harbour Street", yieldPct: null },
    ],
    onManage: noop,
  },
  /** No rent linked to any property. */
  noRent: {
    properties: [{ id: "p2", name: "Buy-to-let property", yieldPct: null }],
    onManage: noop,
  },
  /** A buy to let mortgage with no rental property saved: added here, on the mortgage's form. */
  noProperties: { properties: [], onManage: noop, onAddProperty: noop },
  /** The same, with the mortgage already on a property not marked as let: "Edit on Accounts". */
  noPropertiesNoAdd: { properties: [], onManage: noop },
} satisfies Record<string, BtlOverviewProps>;
