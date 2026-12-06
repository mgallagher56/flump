import type { McpTokenFormProps } from "./McpTokenForm";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mcpTokenFormStates = {
  ready: {
    name: "Claude Desktop",
    onChangeName: noop,
    expiryDays: "90",
    onChangeExpiryDays: noop,
    allowStaging: false,
    onChangeAllowStaging: noop,
    creating: false,
    onSubmit: noop,
    onCancel: noop,
  },
  emptyName: {
    name: "   ",
    onChangeName: noop,
    expiryDays: "365",
    onChangeExpiryDays: noop,
    allowStaging: true,
    onChangeAllowStaging: noop,
    creating: false,
    onSubmit: noop,
    onCancel: noop,
  },
  creating: {
    name: "Claude Desktop",
    onChangeName: noop,
    expiryDays: "30",
    onChangeExpiryDays: noop,
    allowStaging: false,
    onChangeAllowStaging: noop,
    creating: true,
    onSubmit: noop,
    onCancel: noop,
  },
} satisfies Record<string, McpTokenFormProps>;
