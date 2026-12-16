import type { PhoneTabsSettingProps } from "./PhoneTabsSetting";

const onChange = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const phoneTabsSettingStates = {
  defaults: { phoneTabs: null, enabledPages: [], onChange },
  custom: { phoneTabs: ["debt", "pension", "mortgage"], enabledPages: [], onChange },
  switchedOff: {
    phoneTabs: ["tax", "accounts", "budget"],
    enabledPages: ["accounts", "budget"],
    onChange,
  },
  /** The invoicing switch on: Work log is offered and picked. */
  workLog: {
    phoneTabs: ["invoicing", "accounts", "budget"],
    enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
    onChange,
  },
  disabled: {
    phoneTabs: ["debt", "pension", "mortgage"],
    enabledPages: [],
    disabled: true,
    onChange,
  },
  busy: { phoneTabs: ["debt", "pension", "mortgage"], enabledPages: [], busy: true, onChange },
} satisfies Record<string, PhoneTabsSettingProps>;
