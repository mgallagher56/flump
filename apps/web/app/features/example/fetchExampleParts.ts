/**
 * One hop to the example's parts. An `import()` lists every file its module needs beside the call,
 * so the app shell, which every page loads, asks for this small file and only this one has the list.
 */
export const fetchExampleParts = () => import("./exampleParts");
