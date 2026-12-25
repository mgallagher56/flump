/**
 * Fetched before the parts themselves: the page that asks for a late part carries the list of
 * every file that part needs, and Home's first load has no room for that list.
 */
export const fetchHomeBoardParts = () =>
  import("./homeBoardParts").then((module) => module.homeBoardParts);
