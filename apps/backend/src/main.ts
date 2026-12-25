import "./config/timezone";
import "./instrument";
import "reflect-metadata";
import { ConfigModule } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { validateBootEnv } from "./config/boot-guards";
import { applySecurity } from "./config/security.config";
import { crash, installCrashHandlers } from "./observability/crash-policy";
import { createAppLogger } from "./observability/logger";
import { requestContextMiddleware } from "./observability/request-context.middleware";
import { FLUMP_ROUTES } from "./product/api-routes";

// Built from the raw environment so a config failure can still be logged (scrubbed) before exit.
const logger = createAppLogger(process.env);
installCrashHandlers({ logger });

async function bootstrap() {
  // AppModule's ConfigModule.forRoot loads a local .env into process.env; wait for it.
  await ConfigModule.envVariablesLoaded;
  // M18: every variable is checked once, before Nest builds a single provider. Throws a named
  // error (EnvValidationError or a boot guard) naming variables only.
  const env = validateBootEnv(process.env);

  // Body parsing is configured in applySecurity (explicit per-route limits).
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger });

  // Before applySecurity so the id and access log cover every request, including the v1 alias.
  app.use(requestContextMiddleware);
  // Trust proxy is 1 hop in production: a private-network caller inside the Railway project can
  // set X-Forwarded-For, so the browser's address comes only from the signed client IP header
  // (see resolveTrustProxyHops). A new service proxying user traffic would reopen IP spoofing.
  applySecurity(
    app,
    {
      NODE_ENV: env.NODE_ENV,
      CORS_ALLOWED_ORIGINS: env.CORS_ALLOWED_ORIGINS,
      TRUST_PROXY_HOPS: env.TRUST_PROXY_HOPS?.toString(),
    },
    FLUMP_ROUTES.all,
  );
  // Close the TypeORM pool (and other providers) on SIGTERM/SIGINT.
  app.enableShutdownHooks();
  // No host: Node then listens on `::`, dual stack (IPv4 arrives as ::ffff:a.b.c.d), or on
  // 0.0.0.0 where the machine has no IPv6. "0.0.0.0" alone refused IPv6, and Railway's private
  // network (the web server's BACKEND_INTERNAL_URL) is IPv6 only in legacy environments.
  await app.listen(env.PORT ?? 4000);
}

// L7: a failed boot is logged (scrubbed), reported, flushed with a timeout and exits 1.
bootstrap().catch((error: unknown) => crash("bootstrap", error, { logger }));
