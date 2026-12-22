import type { PictureSceneProps } from "./PictureScene";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pictureSceneStates = {
  checkIn: { scene: "check-in" },
  checkInDone: { scene: "check-in-done" },
  finished: { scene: "check-in-done", settleOnce: "sample-finish" },
} satisfies Record<string, PictureSceneProps>;
