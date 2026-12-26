import type { EntityManager } from "typeorm";

export abstract class JoinedAreas {
  abstract show(
    em: EntityManager,
    userId: string,
    area: string,
    options?: { skipSetUp?: boolean },
  ): Promise<void>;
}
