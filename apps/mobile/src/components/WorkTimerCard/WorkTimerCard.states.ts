import type { WorkTimerCardProps } from "./WorkTimerCard";

const ignore = () => undefined;
// A fixed clock, so the running time is the same in the gallery and the tests: 1 h 5 m 9 s.
const NOW = new Date("2026-12-21T10:00:00.000Z");
const now = () => NOW;

const RUNNING = {
  id: "22222222-2222-4222-8222-222222222222",
  startedAt: "2026-12-21T08:54:51.000Z",
  description: "Website copy",
  clientName: "Acme Studio",
  hourlyRate: 36,
  workLogEntryId: null,
  createdAt: "2026-12-21T08:54:51.000Z",
  updatedAt: "2026-12-21T08:54:51.000Z",
};

const ENTRIES = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    date: "2026-12-20",
    description: "Logo design",
    clientName: "Acme Studio",
  },
];

export const workTimerCardStates = {
  notRunning: {
    timer: null,
    entries: ENTRIES,
    defaultHourlyRate: 36,
    now,
    onStart: ignore,
    onStop: ignore,
    onDiscard: ignore,
  },
  running: {
    timer: RUNNING,
    entries: ENTRIES,
    defaultHourlyRate: 36,
    now,
    onStart: ignore,
    onStop: ignore,
    onDiscard: ignore,
  },
  addingToEntry: {
    timer: { ...RUNNING, description: "Logo design", workLogEntryId: ENTRIES[0]?.id ?? null },
    entries: ENTRIES,
    defaultHourlyRate: 36,
    now,
    onStart: ignore,
    onStop: ignore,
    onDiscard: ignore,
  },
  // Started 11 hours before the clock: the note to change the hours after saving.
  runningLong: {
    timer: { ...RUNNING, startedAt: "2026-12-20T23:00:00.000Z" },
    entries: ENTRIES,
    defaultHourlyRate: 36,
    now,
    onStart: ignore,
    onStop: ignore,
    onDiscard: ignore,
  },
  offline: {
    timer: RUNNING,
    entries: ENTRIES,
    defaultHourlyRate: 36,
    offline: true,
    now,
    onStart: ignore,
    onStop: ignore,
    onDiscard: ignore,
  },
  stoppedElsewhere: {
    timer: null,
    entries: [],
    defaultHourlyRate: null,
    error: "This timer was already stopped or discarded, perhaps on another device.",
    now,
    onStart: ignore,
    onStop: ignore,
    onDiscard: ignore,
  },
} satisfies Record<string, WorkTimerCardProps>;
