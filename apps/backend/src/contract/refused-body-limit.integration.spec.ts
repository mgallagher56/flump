import "reflect-metadata";
import { Controller, Injectable, Logger, Patch, Post, UseGuards } from "@nestjs/common";
import type { CanActivate, ExecutionContext, INestApplication } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FLUMP_ROUTES } from "../product/api-routes";
import { RateLimit } from "../security";
import { SecurityModule } from "../security/security.module";
import { UserRateLimitInterceptor } from "../security/user-rate-limit.interceptor";
import { ContractShadowInterceptor, REFUSED_BODY_LIMIT } from "./contract-shadow.interceptor";
import { ApiRoutesModule } from "./route-table";

@Injectable()
class HeaderAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const id = req.headers["x-test-user"];
    if (typeof id === "string") {
      req.user = { id };
    }
    return true;
  }
}

@Controller()
@UseGuards(HeaderAuthGuard)
class ProbeController {
  @Post("accounts")
  @RateLimit("feedbackSubmit")
  create() {
    return { ok: true };
  }

  @Patch("accounts/:id")
  update() {
    return { ok: true };
  }
}

/** In PlatformModule's order: the check, then the limiter. */
describe("refused bodies", () => {
  let app: INestApplication;
  const good = { name: "Cash", type: "Current", balance: 1 };
  const bad = { ...good, nope: 1 };
  const id = "6f1c1f3e-9d6e-4c0e-9f43-0a1b2c3d4e5f";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SecurityModule, ApiRoutesModule.forRoot(FLUMP_ROUTES)],
      controllers: [ProbeController],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ContractShadowInterceptor },
        { provide: APP_INTERCEPTOR, useClass: UserRateLimitInterceptor },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });
  afterAll(() => app.close());

  const create = (user: string, body: object) =>
    request(app.getHttpServer()).post("/accounts").set("x-test-user", user).send(body);
  const rename = (user: string) =>
    request(app.getHttpServer())
      .patch(`/accounts/${id}`)
      .set("x-test-user", user)
      .send({ name: "Cash" });
  const refuse = async (user: string, times: number) => {
    for (let n = 0; n < times; n += 1) {
      expect((await create(user, bad)).status).toBe(400);
    }
  };

  it("answers 429 once a person has had too many refused, and holds no one else", async () => {
    await refuse("ann", REFUSED_BODY_LIMIT.limit);
    const held = await create("ann", bad);
    expect(held.status).toBe(429);
    expect(held.body).toMatchObject({ code: "rate_limited" });
    expect(Number(held.headers["retry-after"])).toBeGreaterThan(0);
    // The hold covers every route that takes a body, whatever the body.
    const other = await rename("ann");
    expect(other.status).toBe(429);
    expect((await create("bea", good)).status).toBe(201);
  });

  it("uses up none of the route's own allowance", async () => {
    // `feedbackSubmit` allows five an hour.
    await refuse("cat", 20);
    for (let n = 0; n < 5; n += 1) {
      expect((await create("cat", good)).status).toBe(201);
    }
    expect((await create("cat", good)).status).toBe(429);
  });

  it("never counts a body that passes", async () => {
    for (let n = 0; n <= REFUSED_BODY_LIMIT.limit; n += 1) {
      expect((await rename("dee")).status).toBe(200);
    }
    expect((await create("dee", bad)).status).toBe(400);
  });
});
