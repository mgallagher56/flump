import type { HoursLogProps } from "./HoursLog";

const done = () => Promise.resolve();

export const hoursLogStates = {
  nothingLogged: {
    list: { entries: [], loggedHoursAWeek: null },
    loadError: null,
    usualHoursAWeek: 20,
    today: "2026-12-18",
    onAdd: done,
    onRemove: done,
  },
  // A week in December (40.5 hours) and November as a whole month (120 hours).
  withLoggedHours: {
    list: {
      entries: [
        {
          id: "a",
          periodStart: "2026-12-07",
          periodEnd: "2026-12-13",
          hours: 40.5,
          createdAt: "2026-12-14T09:00:00.000Z",
          updatedAt: "2026-12-14T09:00:00.000Z",
        },
        {
          id: "b",
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          hours: 120,
          createdAt: "2026-12-01T09:00:00.000Z",
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
      ],
      loggedHoursAWeek: 30.25,
    },
    loadError: null,
    usualHoursAWeek: 20,
    today: "2026-12-18",
    onAdd: done,
    onRemove: done,
  },
  offline: {
    list: { entries: [], loggedHoursAWeek: null },
    loadError: null,
    usualHoursAWeek: 20,
    today: "2026-12-18",
    offline: true,
    onAdd: done,
    onRemove: done,
  },
  loadFailed: {
    list: null,
    loadError: "Your logged hours did not load. Try again later.",
    usualHoursAWeek: 20,
    today: "2026-12-18",
    onAdd: done,
    onRemove: done,
  },
} satisfies Record<string, HoursLogProps>;
