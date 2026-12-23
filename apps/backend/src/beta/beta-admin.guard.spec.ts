import { NotFoundException } from "@nestjs/common";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { describeException } from "../contract/api-exception.filter";
import { BetaAdminGuard } from "./beta-admin.guard";

const ADMIN = ["user", "admin"].join("_");
const OTHER = ["user", "other"].join("_");

const ctx = (userId: string | undefined, method = "GET", originalUrl = "/beta/admin") =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ method, originalUrl, url: originalUrl, user: { id: userId } }),
    }),
  }) as never;

const refuse = (userId: string | undefined, method?: string, url?: string) => {
  try {
    new BetaAdminGuard().canActivate(ctx(userId, method, url));
  } catch (error) {
    return error as NotFoundException;
  }
  throw new Error("expected a refusal");
};

describe("BetaAdminGuard", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it("lets an admin through", () => {
    process.env.BETA_ADMIN_USER_IDS = ` ${ADMIN} , user_two`;
    expect(new BetaAdminGuard().canActivate(ctx(ADMIN))).toBe(true);
  });

  it("answers anyone else, or every caller with no admins set, as an unknown route", () => {
    process.env.BETA_ADMIN_USER_IDS = ADMIN;
    const err = refuse(OTHER, "DELETE", "/v1/beta/admin/members/x");
    expect(err).toBeInstanceOf(NotFoundException);
    expect(err.getResponse()).toEqual({
      message: "Cannot DELETE /v1/beta/admin/members/x",
      error: "Not Found",
      statusCode: 404,
    });
    expect(describeException(err)).toEqual(
      describeException(new NotFoundException("Cannot GET /no-such-route")),
    );
    expect(refuse(undefined)).toBeInstanceOf(NotFoundException);
    delete process.env.BETA_ADMIN_USER_IDS;
    expect(refuse(ADMIN)).toBeInstanceOf(NotFoundException);
  });
});
