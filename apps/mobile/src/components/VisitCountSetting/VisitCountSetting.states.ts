import type { VisitCountSettingProps } from "./VisitCountSetting";

const onChange = () => undefined;
const onOpenLink = () => undefined;
const marketingOrigin = "https://flump.example";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const visitCountSettingStates = {
  on: { state: "on", onChange, marketingOrigin, onOpenLink },
  off: { state: "off", onChange, marketingOrigin, onOpenLink },
  unknown: { state: "unknown", onChange, marketingOrigin, onOpenLink },
} satisfies Record<string, VisitCountSettingProps>;
