// The lazy `import("../../apps/backend/node_modules/pg")` in the ops scripts resolves to pg's
// JavaScript, which has no declarations. Each import site asserts the shape it uses (PgClient in
// ./pg-client.ts), so the module itself is declared opaque here.
declare module "*/apps/backend/node_modules/pg" {
  export const Client: unknown;
}
