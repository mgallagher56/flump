import { Global, Logger, Module } from "@nestjs/common";
import { resolveAuthMode } from "./auth.config";
import { AuthGuard } from "./auth.guard";
import { DevBypassVerifier } from "./dev-bypass.verifier";
import { configuredMcpResource } from "./mcp-oauth.config";
import { TOKEN_VERIFIER } from "./token-verifier";
import type { TokenVerifier } from "./token-verifier";
import { resolveWorkosIssuer, WorkOsJwtVerifier, workosJwksFromUrl } from "./workos-jwt.verifier";

export const AUTH_MODE = "AUTH_MODE";

@Global()
@Module({
  providers: [
    {
      // Computed once; throws at boot (before listening) on invalid config.
      provide: AUTH_MODE,
      useFactory: (): "workos" | "dev" => resolveAuthMode(process.env),
    },
    {
      provide: TOKEN_VERIFIER,
      inject: [AUTH_MODE],
      useFactory: (mode: "workos" | "dev"): TokenVerifier => {
        if (mode === "dev") {
          new Logger("AuthModule").warn(
            "AUTH_DEV_BYPASS is enabled: the mock session token is accepted. Never use in production.",
          );
          return new DevBypassVerifier();
        }
        const clientId = process.env.WORKOS_CLIENT_ID as string;
        return new WorkOsJwtVerifier({
          jwks: workosJwksFromUrl(clientId),
          issuer: resolveWorkosIssuer(clientId, process.env),
          clientId,
          // An AI app's OAuth access token (audience: the MCP URL) is never a web session.
          refusedAudiences: [configuredMcpResource(process.env)].filter(
            (aud): aud is string => aud !== undefined,
          ),
        });
      },
    },
    AuthGuard,
  ],
  exports: [AUTH_MODE, TOKEN_VERIFIER, AuthGuard],
})
export class AuthModule {}
