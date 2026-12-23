import { afterAll } from "vite-plus/test";
import { rememberPrototypes } from "./rememberPrototypes";

/**
 * Gives the next spec file the DOM prototypes this one started with (not a class's own statics). A project on the `vmForks` pool
 * keeps modules and globals apart, but happy-dom is loaded once per worker and its classes are
 * shared, so a method one file replaces on `Element.prototype` reaches the next. A later
 * `vi.spyOn` on that method then returns the old mock, with the calls it already had.
 */
const restore = rememberPrototypes(globalThis);

afterAll(restore);
