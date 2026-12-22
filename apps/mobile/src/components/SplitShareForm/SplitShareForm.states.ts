import type { SplitShareFormProps } from "./SplitShareForm";

const noop = () => undefined;
const base = {
  onTryAgain: noop,
  onMake: noop,
  onSend: noop,
  onCopy: async () => true,
  onTurnOff: noop,
  onClose: noop,
};
const link = `https://app.example/split/${"a1B2c3D4e5".repeat(4)}xyz`;

export const splitShareFormStates = {
  none: { ...base, link: null },
  on: { ...base, link },
  loading: { ...base, link: undefined },
  "could not load": { ...base, link: undefined, loadFailed: true },
  offline: { ...base, link, offline: true },
} satisfies Record<string, SplitShareFormProps>;
