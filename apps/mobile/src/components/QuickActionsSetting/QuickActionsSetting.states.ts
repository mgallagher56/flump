import type { QuickActionsSettingProps } from "./QuickActionsSetting";

const onChange = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const quickActionsSettingStates = {
  /** Nothing saved: the three default actions and an empty fourth slot. */
  defaults: { quickActions: null, enabledPages: [], onChange },
  /** Four picks in the person's order. */
  custom: {
    quickActions: ["checkIn", "addDebt", "addPensionPot", "addSavingsAccount"],
    enabledPages: [],
    onChange,
  },
  /** An empty pick: every slot empty, the menu shows no quick actions. */
  empty: { quickActions: [], enabledPages: [], onChange },
  /** Cards and loans switched off while Add a debt is picked. */
  switchedOff: {
    quickActions: ["addDebt", "addAccount"],
    enabledPages: ["accounts", "budget"],
    onChange,
  },
  /** Self-employed: Log work is offered and picked. */
  workLog: {
    quickActions: ["logWork"],
    enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
    onChange,
  },
  disabled: { quickActions: ["checkIn"], enabledPages: [], disabled: true, onChange },
  busy: { quickActions: ["checkIn"], enabledPages: [], busy: true, onChange },
} satisfies Record<string, QuickActionsSettingProps>;
