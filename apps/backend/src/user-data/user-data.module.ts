import { Global, Module } from "@nestjs/common";
import type { DynamicModule, Type } from "@nestjs/common";
import { BEFORE_ERASURE, USER_DATA } from "./user-data";
import type { BeforeErasure, UserData } from "./user-data";

/** Provides what the product declares about its users' data to every module. */
@Global()
@Module({})
export class UserDataModule {
  static forRoot(options: {
    userData: UserData;
    beforeErasure: Type<BeforeErasure>;
    /** The modules `beforeErasure` takes its own dependencies from. */
    imports: Array<Type>;
  }): DynamicModule {
    return {
      module: UserDataModule,
      imports: options.imports,
      providers: [
        { provide: USER_DATA, useValue: options.userData },
        { provide: BEFORE_ERASURE, useClass: options.beforeErasure },
      ],
      exports: [USER_DATA, BEFORE_ERASURE],
    };
  }
}
