import "reflect-metadata";
import { RequestMethod } from "@nestjs/common";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { AppModule } from "../../src/app.module";
import { ALLOW_UNINVITED } from "../../src/auth/allow-uninvited";
import { AuthGuard } from "../../src/auth/auth.guard";
import { PUBLIC_WEBHOOK } from "../../src/auth/public-webhook";
import { ALLOW_WITHOUT_TERMS } from "../../src/auth/terms-acceptance";
import { RATE_LIMIT_CLASS } from "../../src/security/rate-limit.decorator";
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
  /** The reason given to `@PublicWebhook(reason)`, or null when absent. */
  publicWebhook: string | null;
  /**
   * The `@RateLimit(cls)` class the guards read, handler first then controller (as
   * `Reflector.getAllAndOverride` does), or null when neither carries one.
   */
  rateLimitClass: string | null;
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
function handlerNames(proto: unknown): Array<string> {
  const names = new Set<string>();
  let p: unknown = proto;
  while (typeof p === "object" && p !== null && p !== Object.prototype) {
    for (const name of Object.getOwnPropertyNames(p)) {
      names.add(name);
    }
    p = Object.getPrototypeOf(p);
  }
  return [...names];
}

/** What route metadata is read from: a controller class or one of its handler functions. */
type RouteTarget = { name: string };

/** The handler function `name` on `proto` or its prototype chain, if that is a function, else null. */
function handlerOf(proto: unknown, name: string) {
  let p = proto;
  while (typeof p === "object" && p !== null) {
    const descriptor = Object.getOwnPropertyDescriptor(p, name);
    if (descriptor) {
      const value: unknown = descriptor.value;
      return typeof value === "function" ? value : null;
    }
    p = Object.getPrototypeOf(p);
  }
  return null;
}

/** A string metadata value (a route path), or undefined when absent; anything else fails loudly. */
function metaString(key: string, target: RouteTarget): string | undefined {
  const value: unknown = Reflect.getMetadata(key, target);
  if (value !== undefined && typeof value !== "string") {
    throw new Error(`routes.ts: ${key} is not a string`);
  }
  return value;
}

/** A numeric metadata value (a request method), or undefined when absent. */
function metaNumber(key: string, target: RouteTarget): number | undefined {
  const value: unknown = Reflect.getMetadata(key, target);
  if (value !== undefined && typeof value !== "number") {
    throw new Error(`routes.ts: ${key} is not a number`);
  }
  return value;
}

/** The guards a class or handler lists, or none. */
function metaGuards(target: RouteTarget): Array<unknown> {
  const value: unknown = Reflect.getMetadata(GUARDS_METADATA, target);
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("routes.ts: guards metadata is not a list");
  }
  return value;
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

/** The rate-limit class on a handler, else on its controller, else null. */
function rateLimitClassOf(handler: RouteTarget, controller: RouteTarget): string | null {
  const own = metaString(RATE_LIMIT_CLASS, handler);
  return own ?? metaString(RATE_LIMIT_CLASS, controller) ?? null;
}

export function registeredRoutes(): Array<RegisteredRoute> {
  const controllers = moduleControllers(AppModule);
  const routes: Array<RegisteredRoute> = [];
  for (const controller of controllers) {
    const prefix = metaString(PATH_METADATA, controller) ?? "/";
    const classGuards = metaGuards(controller);
    const proto: unknown = controller.prototype;
    for (const name of handlerNames(proto)) {
      const handler = handlerOf(proto, name);
      if (handler === null) {
        continue;
      }
      const verb = metaNumber(METHOD_METADATA, handler);
      if (verb === undefined) {
        continue;
      }
      if (VERBS[verb] === undefined) {
        // ALL, OPTIONS, HEAD and SEARCH are not modelled; fail loudly rather than skip a route.
        throw new Error(`routes.ts: unsupported request method ${verb} on ${name}`);
      }
      const sub = metaString(PATH_METADATA, handler) ?? "/";
      const methodGuards = metaGuards(handler);
      routes.push({
        key: `${VERBS[verb]} ${joinPath(prefix, sub)}`,
        guarded: [...classGuards, ...methodGuards].includes(AuthGuard),
        allowUninvited: Reflect.getMetadata(ALLOW_UNINVITED, handler) === true,
        allowWithoutTerms: readReason(Reflect.getMetadata(ALLOW_WITHOUT_TERMS, handler)),
        publicWebhook: readReason(Reflect.getMetadata(PUBLIC_WEBHOOK, handler)),
        rateLimitClass: rateLimitClassOf(handler, controller),
      });
    }
  }
  return routes;
}
