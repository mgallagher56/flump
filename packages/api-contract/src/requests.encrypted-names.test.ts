import { describe, expect, it } from "vite-plus/test";
import {
  CreateAccountRequest,
  CreateMortgageWithPropertyRequest,
  UpdateAccountRequest,
  AccountGoalRequest,
} from "./domains/accounts.js";
import { ImportAccount } from "./domains/imports.js";
import { CreateMcpTokenRequest } from "./domains/mcp-tokens.js";
import { UpdateProfileRequest } from "./domains/update-profile.js";
import {
  ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
  looksLikeEncryptedName,
  NAME_CIPHERTEXT_PATTERN,
} from "./primitives.js";

// E36 H4: account names, goal labels and AI connection names are stored encrypted, so a typed
// value in the encrypted format is refused at the boundary and no stored plaintext can look like
// ciphertext. Built at runtime: none of these is a real ciphertext.
const IV = "0".repeat(24);
const TAG = "1".repeat(32);
// 63 characters, so it fits the 64-character AI connection name limit.
const LOOKALIKE = `v1:${IV}:${TAG}:ab`;

function firstMessage(result: {
  success: boolean;
  error?: { issues: Array<{ message: string }> };
}) {
  return result.success ? null : (result.error?.issues[0]?.message ?? null);
}

describe("looksLikeEncryptedName", () => {
  it("matches the stored format, lower-case hex only", () => {
    expect(looksLikeEncryptedName(LOOKALIKE)).toBe(true);
    expect(looksLikeEncryptedName(`v27:${IV}:${TAG}:0f`)).toBe(true);
    expect(NAME_CIPHERTEXT_PATTERN.flags).toBe("");
  });

  it.each([
    ["upper-case hex", `v1:${IV}:${TAG}:ABCD`],
    ["version 0", `v0:${IV}:${TAG}:ab`],
    ["capital V", `V1:${IV}:${TAG}:ab`],
    ["a short IV", `v1:${"0".repeat(23)}:${TAG}:ab`],
    ["a short tag", `v1:${IV}:${"1".repeat(31)}:ab`],
    ["no ciphertext", `v1:${IV}:${TAG}:`],
    ["an ordinary name", "Joint savings"],
  ])("does not match %s", (_label, value) => {
    expect(looksLikeEncryptedName(value)).toBe(false);
  });
});

describe("a typed name in the encrypted format is refused", () => {
  it("on account create, update, mortgage property and import", () => {
    const create = CreateAccountRequest.safeParse({ name: LOOKALIKE, type: "Current", balance: 1 });
    expect(firstMessage(create)).toBe(ENCRYPTED_NAME_LOOKALIKE_MESSAGE);
    expect(firstMessage(UpdateAccountRequest.safeParse({ name: LOOKALIKE }))).toBe(
      ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
    );
    expect(
      CreateMortgageWithPropertyRequest.shape.property.safeParse({
        name: LOOKALIKE,
        balance: 250_000,
      }).success,
    ).toBe(false);
    expect(ImportAccount.safeParse({ ref: "acc-1", name: LOOKALIKE, type: "Saving" }).success).toBe(
      false,
    );
  });

  it("after trimming, so surrounding spaces do not get it through", () => {
    expect(UpdateAccountRequest.safeParse({ name: `  ${LOOKALIKE}  ` }).success).toBe(false);
    expect(AccountGoalRequest.safeParse({ label: ` ${LOOKALIKE} ` }).success).toBe(false);
  });

  it("on a goal label, which still accepts null, empty and ordinary text", () => {
    expect(firstMessage(AccountGoalRequest.safeParse({ label: LOOKALIKE }))).toBe(
      ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
    );
    expect(AccountGoalRequest.parse({ label: null }).label).toBeNull();
    expect(AccountGoalRequest.parse({ label: "" }).label).toBe("");
    expect(AccountGoalRequest.parse({ label: "House deposit" }).label).toBe("House deposit");
  });

  it("on an AI connection name", () => {
    expect(firstMessage(CreateMcpTokenRequest.safeParse({ name: LOOKALIKE }))).toBe(
      ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
    );
    expect(CreateMcpTokenRequest.parse({ name: "Claude desktop" }).name).toBe("Claude desktop");
  });

  it("on a first or last name, which still accepts null, empty and ordinary text", () => {
    expect(firstMessage(UpdateProfileRequest.safeParse({ firstName: LOOKALIKE }))).toBe(
      ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
    );
    expect(firstMessage(UpdateProfileRequest.safeParse({ lastName: ` ${LOOKALIKE} ` }))).toBe(
      ENCRYPTED_NAME_LOOKALIKE_MESSAGE,
    );
    expect(UpdateProfileRequest.parse({ firstName: null, lastName: "" })).toEqual({
      firstName: null,
      lastName: "",
    });
    expect(
      UpdateProfileRequest.parse({ firstName: "Ada", lastName: `v1:${IV}:${TAG}:AB` }),
    ).toEqual({ firstName: "Ada", lastName: `v1:${IV}:${TAG}:AB` });
  });

  it("but keeps names that only resemble the format", () => {
    expect(UpdateAccountRequest.parse({ name: `v1:${IV}:${TAG}:ABCD` }).name).toBe(
      `v1:${IV}:${TAG}:ABCD`,
    );
    expect(UpdateAccountRequest.parse({ name: "v1 savings" }).name).toBe("v1 savings");
  });
});
