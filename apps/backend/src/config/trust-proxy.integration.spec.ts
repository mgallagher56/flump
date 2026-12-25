import { Controller, Get, Req } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { FLUMP_ROUTES } from "../product/api-routes";
import { clientKey } from "../security/client-key";
import { applySecurity } from "./security.config";

@Controller()
class IpProbeController {
  @Get("ip")
  ip(@Req() req: { ip?: string }) {
    return { ip: req.ip ?? null };
  }
}

/**
 * The web server calls the backend either through Railway's edge (public URL), which sets
 * X-Forwarded-For, or directly on the private network (BACKEND_INTERNAL_URL), which adds no
 * forwarding header. The production hop count (1) must give the right address both ways: the
 * edge's entry when there is one, the socket peer (the web server itself) when there is none.
 * Listens like main.ts (no host: dual stack where the machine has IPv6).
 */
describe("trust proxy in production: edge and direct private calls", () => {
  let app: INestApplication;
  let base: URL | undefined;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [IpProbeController],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
    applySecurity(app, { NODE_ENV: "production" }, FLUMP_ROUTES.all);
    await app.listen(0);
    base = new URL(`http://127.0.0.1:${new URL(await app.getUrl()).port}/ip`);
  });

  afterAll(async () => {
    await app.close();
  });

  const IpBody = z.object({ ip: z.string() });
  const ipFor = async (headers: Record<string, string> = {}) => {
    const res = await fetch(String(base), { headers });
    return IpBody.parse(await res.json()).ip;
  };

  it("keys a direct call with no X-Forwarded-For on the socket peer", async () => {
    // Over a dual-stack socket an IPv4 peer is ::ffff:127.0.0.1; the rate-limit key is the same.
    expect(clientKey(await ipFor())).toBe("127.0.0.1");
  });

  it("takes the address the edge appended, never an earlier client-supplied one", async () => {
    expect(await ipFor({ "x-forwarded-for": "198.51.100.1, 203.0.113.9" })).toBe("203.0.113.9");
  });
});
