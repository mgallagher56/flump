import { afterAll } from "vite-plus/test";

/**
 * Gives the next spec file the environment this one started with. The unit project runs its files
 * in VM contexts (vitest.config.ts), which keep modules and globals apart but share the worker's
 * `process`. Many specs replace `process.env` with a copy, and a later file's `vi.stubEnv` then
 * undoes its stubs on the object that was replaced, not the one in use.
 */
const env = process.env;
const saved = { ...env };

afterAll(() => {
  process.env = env;
  for (const name of Object.keys(env)) {
    if (!(name in saved)) {
      delete env[name];
    }
  }
  Object.assign(env, saved);
});
