import {
  isPageEnabled,
  isSetUpDue,
  sectionSwitchUpdate,
  SETTINGS_SWITCH_KEYS,
} from "@flump/api-contract";
import { Global, Injectable, Module } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { JoinedAreas } from "../common/joined-areas";
import { UserProfile } from "../entities/user-profile.entity";

@Injectable()
export class SettingsAreas implements JoinedAreas {
  async show(
    em: EntityManager,
    userId: string,
    area: string,
    { skipSetUp = false }: { skipSetUp?: boolean } = {},
  ): Promise<void> {
    const key = SETTINGS_SWITCH_KEYS.find((known) => known === area);
    if (!key) {
      throw new Error(`"${area}" is not a switch in Settings`);
    }
    const profiles = em.getRepository(UserProfile);
    await profiles.createQueryBuilder().insert().values({ userId }).orIgnore().execute();
    const profile = await profiles.findOneOrFail({
      where: { userId },
      lock: { mode: "for_no_key_update" },
    });
    if (!isPageEnabled(profile.enabledPages, key)) {
      Object.assign(profile, sectionSwitchUpdate(profile, { [key]: true }));
    }
    if (skipSetUp && isSetUpDue(profile)) {
      profile.introsSeen = [...(profile.introsSeen ?? []), "setup"];
    }
    await profiles.save(profile);
  }
}

@Global()
@Module({
  providers: [{ provide: JoinedAreas, useClass: SettingsAreas }],
  exports: [JoinedAreas],
})
export class JoinedAreasModule {}
