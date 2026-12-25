/**
 * Fetched before the charts themselves: the page that asks for a late part carries the list of
 * every file that part needs, and Home's first load has no room for that list.
 */
export const fetchHomeCharts = () =>
  import("./components/HomeCharts/HomeCharts").then((module) => module.HomeCharts);
