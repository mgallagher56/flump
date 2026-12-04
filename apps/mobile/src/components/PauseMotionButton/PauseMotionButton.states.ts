import type { PauseMotionButtonProps } from "./PauseMotionButton";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pauseMotionButtonStates = {
  moving: { paused: false, onChange: noop },
  paused: { paused: true, onChange: noop },
} satisfies Record<string, PauseMotionButtonProps>;
