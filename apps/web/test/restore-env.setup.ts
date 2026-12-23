import { afterAll } from "vite-plus/test";

/**
 * Gives the next spec file the environment this one started with. The unit project runs its files
 * in VM contexts (vite.config.mts), which keep modules and globals apart but share the worker's
 * `process`, so a variable one file sets (a session cookie's name, say) reaches the next.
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
