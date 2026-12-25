/** Fetched before the chart itself, as `fetchHomeCharts` is, to keep its file list off the page. */
export const fetchExampleHomeChart = () =>
  import("./components/ExampleHomeChart/ExampleHomeChart").then(
    (module) => module.ExampleHomeChart,
  );
