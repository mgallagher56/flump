import type { OrbClusterProps } from "./OrbCluster";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const orbClusterStates = {
  welcome: {
    width: 320,
    orbs: [
      { tone: "teal", size: 180, x: 130, y: 150 },
      { tone: "sky", size: 90, x: 240, y: 100 },
      { tone: "rose", size: 28, x: 60, y: 30 },
    ],
  },
  behindFigures: {
    width: 320,
    behindFigures: true,
    orbs: [{ tone: "violet", size: 160, x: 160, y: 100 }],
  },
} satisfies Record<string, OrbClusterProps>;
