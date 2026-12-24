import type { DisclosurePillProps } from "./DisclosurePill";

const onPress = () => undefined;

export const disclosurePillStates = {
  closed: { label: "Show details", open: false, onPress },
  open: { label: "Hide details", open: true, onPress },
  quiet: { label: "About these estimates", open: false, quiet: true, onPress },
  quietOpen: { label: "About these estimates", open: true, quiet: true, onPress },
  longLabel: {
    label: "Show rental property records for 2026/27",
    open: false,
    onPress,
  },
} satisfies Record<string, DisclosurePillProps>;
