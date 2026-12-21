import type { VisitCountSettingProps } from "./VisitCountSetting";

const onChange = () => undefined;
const onOpenLink = () => undefined;
const marketingOrigin = "https://flump.example";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const visitCountSettingStates = {
  on: { off: false, onChange, marketingOrigin, onOpenLink },
  off: { off: true, onChange, marketingOrigin, onOpenLink },
} satisfies Record<string, VisitCountSettingProps>;
