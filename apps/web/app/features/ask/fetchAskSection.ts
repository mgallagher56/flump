/** Fetched before the questions themselves, so their long list of files stays out of every page's first load. */
export const fetchAskSection = () =>
  import("./components/AskSection/AskSection").then((module) => module.AskSection);
