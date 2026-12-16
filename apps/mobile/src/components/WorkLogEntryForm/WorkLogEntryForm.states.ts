import type { WorkLogEntryFormProps } from "./WorkLogEntryForm";

const noop = () => undefined;

export const workLogEntryFormStates = {
  addNoDefaultRate: {
    mode: "add",
    initial: {
      date: "2026-11-21",
      description: "",
      clientName: "",
      hoursText: "1",
      hourlyRateText: "",
    },
    defaultHourlyRate: null,
    onSaveAdd: noop,
    onCancel: noop,
  },
  addWithDefaultRate: {
    mode: "add",
    initial: {
      date: "2026-11-21",
      description: "Accessibility review",
      clientName: "Britannia Media Ltd",
      hoursText: "3.5",
      hourlyRateText: "80",
    },
    defaultHourlyRate: 80,
    onSaveAdd: noop,
    onCancel: noop,
  },
  editEntry: {
    mode: "edit",
    initial: {
      description: "Frontend accessibility pass",
      hoursText: "10",
      hourlyRateText: "62.5",
    },
    onSaveEdit: noop,
    onCancel: noop,
  },
  editWithNotes: {
    mode: "edit",
    initial: {
      description: "Frontend accessibility pass",
      notes: "Checked every form.\nFixed two labels.",
      hoursText: "10",
      hourlyRateText: "62.5",
    },
    onSaveEdit: noop,
    onCancel: noop,
  },
  offlineWithError: {
    mode: "add",
    initial: {
      date: "2026-11-21",
      description: "Typed before connection dropped",
      clientName: "",
      hoursText: "2",
      hourlyRateText: "75",
    },
    defaultHourlyRate: null,
    offline: true,
    error:
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    onSaveAdd: noop,
    onCancel: noop,
  },
  /** Offline on a phone that keeps changes (11 December 2026): Save works and says when it goes. */
  addSavesLater: {
    mode: "add",
    initial: {
      date: "2026-11-21",
      description: "Typed on the train",
      clientName: "",
      hoursText: "2",
      hourlyRateText: "75",
    },
    defaultHourlyRate: null,
    savesLater: true,
    onSaveAdd: noop,
    onCancel: noop,
  },
  editSavesLater: {
    mode: "edit",
    initial: {
      description: "Frontend accessibility pass",
      hoursText: "10",
      hourlyRateText: "62.5",
    },
    savesLater: true,
    onSaveEdit: noop,
    onCancel: noop,
  },
} satisfies Record<string, WorkLogEntryFormProps>;
