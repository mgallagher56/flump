import type { PensionDetailsProps } from "./PensionDetails";

const noop = () => {};
const saved = () => Promise.resolve("saved" as const);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pensionDetailsStates = {
  /** The home owner (personas.ts HOMEOWNER): £58,000, 8% and 5%, net pay. */
  owner: {
    hasSalary: true,
    annualSalary: 58_000,
    employeePercent: 8,
    employerPercent: 5,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    methodSet: true,
    editing: false,
    onEditingChange: noop,
    onSave: saved,
  },
  /** A salary with nothing else answered: each reads "Not set", with the rates note. */
  unanswered: {
    hasSalary: true,
    annualSalary: 40_000,
    employeePercent: null,
    employerPercent: null,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    methodSet: false,
    editing: false,
    onEditingChange: noop,
    onSave: saved,
  },
  /** By salary sacrifice, the employer passing its National Insurance on. */
  sacrificeNi: {
    hasSalary: true,
    annualSalary: 112_000,
    employeePercent: 4,
    employerPercent: 6,
    isSalarySacrifice: true,
    isSalarySacrificeEmployerNi: true,
    methodSet: true,
    editing: false,
    onEditingChange: noop,
    onSave: saved,
  },
  /** The form, opened on the owner's saved figures. */
  editing: {
    hasSalary: true,
    annualSalary: 58_000,
    employeePercent: 8,
    employerPercent: 5,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    methodSet: true,
    editing: true,
    onEditingChange: noop,
    onSave: saved,
  },
  /** Offline with edits kept on the phone: the form says a save is kept until reconnecting. */
  savesLater: {
    hasSalary: true,
    annualSalary: 58_000,
    employeePercent: 8,
    employerPercent: 5,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    methodSet: true,
    editing: true,
    onEditingChange: noop,
    onSave: saved,
    savesLater: true,
  },
  /** Offline: no Edit. */
  offline: {
    hasSalary: true,
    annualSalary: 58_000,
    employeePercent: 8,
    employerPercent: 5,
    isSalarySacrifice: false,
    isSalarySacrificeEmployerNi: false,
    methodSet: true,
    editing: false,
    onEditingChange: noop,
  },
} satisfies Record<string, PensionDetailsProps>;
