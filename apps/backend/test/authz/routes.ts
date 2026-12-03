import "reflect-metadata";
import { RequestMethod } from "@nestjs/common";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { AppModule } from "../../src/app.module";
import { ALLOW_UNINVITED } from "../../src/auth/allow-uninvited";
import { AuthGuard } from "../../src/auth/auth.guard";
import { ALLOW_WITHOUT_TERMS } from "../../src/auth/terms-acceptance";
import { moduleControllers } from "../../src/testing/module-controllers";

export interface RegisteredRoute {
  /** "METHOD /path" with Nest `:param` syntax, the matrix key. */
  key: string;
  guarded: boolean;
  /** Marked `@AllowUninvited()`: the AuthGuard's beta refusal does not apply. */
  allowUninvited: boolean;
  /**
   * The reason given to `@AllowWithoutTerms(reason)`: the AuthGuard's terms check does not apply.
   * Null on every other route, which the check covers because it runs inside AuthGuard.
   */
  allowWithoutTerms: string | null;
}

const VERBS: Partial<Record<number, string>> = {
  [RequestMethod.GET]: "GET",
  [RequestMethod.POST]: "POST",
  [RequestMethod.PUT]: "PUT",
  [RequestMethod.PATCH]: "PATCH",
  [RequestMethod.DELETE]: "DELETE",
};

const joinPath = (a: string, b: string) =>
  `/${[a, b]
    .map((s) => s.replaceAll(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/")}`;

/** Own and inherited method names, so a handler on a base controller class is not missed. */
function handlerNames(proto: object): Array<string> {
  const names = new Set<string>();
  for (let p = proto; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const name of Object.getOwnPropertyNames(p)) {
      names.add(name);
    }
  }
  return [...names];
}

/**
 * Every route on AppModule's controllers, read from the Nest metadata the router uses (same as
 * test/contract/route-inventory.spec.ts), with whether AuthGuard is applied at class or method
 * level. APP_GUARD providers are not counted: only an explicit AuthGuard proves authentication.
 */
/** The decorator's reason, or null when absent. Any other stored value is a bug: fail loudly. */
function readReason(value: unknown): string | null {
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("routes.ts: AllowWithoutTerms without a reason");
  }
  return value;
}

export function registeredRoutes(): Array<RegisteredRoute> {
  const controllers = moduleControllers(AppModule);
  const routes: Array<RegisteredRoute> = [];
  for (const controller of controllers) {
    const prefix = (Reflect.getMetadata(PATH_METADATA, controller) as string | undefined) ?? "/";
    const classGuards: Array<unknown> = Reflect.getMetadata(GUARDS_METADATA, controller) ?? [];
    for (const name of handlerNames(controller.prototype)) {
      const handler = (controller.prototype as Record<string, unknown>)[name];
      if (typeof handler !== "function") {
        continue;
      }
      const verb = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
      if (verb === undefined) {
        continue;
      }
      if (VERBS[verb] === undefined) {
        // ALL, OPTIONS, HEAD and SEARCH are not modelled; fail loudly rather than skip a route.
        throw new Error(`routes.ts: unsupported request method ${verb} on ${name}`);
      }
      const sub = (Reflect.getMetadata(PATH_METADATA, handler) as string | undefined) ?? "/";
      const methodGuards: Array<unknown> = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
      routes.push({
        key: `${VERBS[verb]} ${joinPath(prefix, sub)}`,
        guarded: [...classGuards, ...methodGuards].includes(AuthGuard),
        allowUninvited: Reflect.getMetadata(ALLOW_UNINVITED, handler as object) === true,
        allowWithoutTerms: readReason(Reflect.getMetadata(ALLOW_WITHOUT_TERMS, handler as object)),
      });
    }
  }
  return routes;
}
