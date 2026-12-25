/** Fetched before the view itself, so its long list of files stays out of Home's first load. */
export const fetchHouseholdView = () =>
  import("./components/HouseholdDashboardView/HouseholdDashboardView").then(
    (module) => module.HouseholdDashboardView,
  );
