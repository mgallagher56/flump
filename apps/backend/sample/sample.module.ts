import { PLATFORM_GROUPS, PLATFORM_ROUTES, successStatusOf } from "@flump/api-contract";
import type { BaseRoute } from "@flump/api-contract";
import { Module } from "@nestjs/common";
import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { BASE_ENTITIES } from "../src/config/base-entities";
import { resolveDbConfig } from "../src/config/db.config";
import { postgresConnection } from "../src/config/postgres-connection";
import type { RouteTable } from "../src/contract/route-table";
import { PLATFORM_RETENTION } from "../src/platform.data";
import { PlatformModule } from "../src/platform.module";
import type { ProductSettings } from "../src/platform.module";
import { NameEncryptionSubscriber } from "../src/security/name-encryption.subscriber";
import { Person } from "./person";
import { SampleAuthGateModule } from "./sample-auth-gate";
import { NothingBeforeErasure, SAMPLE_USER_DATA } from "./sample-user-data";
import { Task, TASK_ROUTES, TasksModule } from "./tasks";

const all: ReadonlyArray<BaseRoute> = [...PLATFORM_ROUTES, ...TASK_ROUTES];

export const SAMPLE_ROUTES: RouteTable = {
  all,
  groups: [...PLATFORM_GROUPS, "tasks"],
  find: (method, path) => all.find((route) => route.method === method && route.path === path),
  // A route that answers with a secret shown once must not be idempotent: its answer is stored.
  isIdempotent: (route) => route.method === "POST" && successStatusOf(route) === 201,
};

export const SAMPLE_ENTITIES = [...BASE_ENTITIES, Person, Task];

/** The sample's database: a local one, given as DATABASE_URL. */
const database = (env: NodeJS.ProcessEnv): TypeOrmModuleOptions => ({
  ...postgresConnection(resolveDbConfig(env)),
  entities: SAMPLE_ENTITIES,
  subscribers: [NameEncryptionSubscriber],
});

/** What the sample tells the shared server about itself. */
export const SAMPLE_SETTINGS: ProductSettings = {
  routes: SAMPLE_ROUTES,
  switches: {
    keys: [],
    defaults: {},
    partOf: {},
    envAllows: () => false,
    envAllowsEveryone: () => false,
  },
  userData: SAMPLE_USER_DATA,
  beforeErasure: { use: NothingBeforeErasure, imports: [] },
  retention: PLATFORM_RETENTION,
  database,
};

/** The sample product's server: the shared platform and one module of its own. */
@Module({
  imports: [PlatformModule.forRoot(SAMPLE_SETTINGS), SampleAuthGateModule, TasksModule],
})
export class SampleModule {}
