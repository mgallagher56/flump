import { MAX_CHILD_BENEFIT_CHILDREN } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  ACCOUNT_EXPORT_SCHEMA_VERSION,
  ACCOUNT_EXPORT_SECTIONS,
  AccountExportAuditEvent,
  AccountExportBankConnection,
  AccountExportBankOAuthState,
  AccountExportDocument,
  AccountExportMcpToken,
} from "./domains/account-export.js";
import {
  AcceptTermsRequest,
  AcceptTermsResponse,
  DELETE_USER_CONFIRMATION,
  DeleteUserRequest,
  DeleteUserResponse,
  HousingStatus,
  TermsStatusResponse,
  UserProfileResponse,
} from "./domains/profile.js";
import { UpdateChecklistRequest, UpdateProfileRequest } from "./domains/update-profile.js";
import { ERROR_CODES } from "./errors.js";

const parsePhoneTabs = (phoneTabs: unknown) =>
  UpdateProfileRequest.safeParse({ phoneTabs }).success;
const acceptsHidden = (yourYearHidden: unknown) =>
  UpdateProfileRequest.safeParse({ yourYearHidden }).success;
const acceptsStart = (yearStartMonth: unknown) =>
  UpdateProfileRequest.safeParse({ yearStartMonth }).success;

describe("yearStartMonth", () => {
  it("accepts a month of the year and null, and refuses anything else", () => {
    expect([null, 1, 12].map(acceptsStart)).toEqual([true, true, true]);
    expect([0, 13, 1.5, "4"].map(acceptsStart)).toEqual([false, false, false, false]);
  });
});

const accepts = (goalOrder: unknown) => UpdateProfileRequest.safeParse({ goalOrder }).success;
const id = (n: number) => `6f1c2b52-3f0a-4d0e-9a53-${String(n).padStart(12, "0")}`;
const many = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: "goal", id: id(i) }));

describe("goalOrder", () => {
  it("accepts up to 30 goals and debts, each once, or none", () => {
    const same = [
      { kind: "goal", id: id(1) },
      { kind: "debt", id: id(1) },
    ];
    expect([null, [], same, many(30)].map(accepts)).toEqual([true, true, true, true]);
  });

  it("refuses more, a repeat, another kind and anything beside the id", () => {
    const refused = [
      many(31),
      [...many(1), ...many(1)],
      [{ kind: "mortgage", id: id(1) }],
      [{ kind: "goal", id: "1" }],
      [{ kind: "goal", id: id(1), amount: 5 }],
    ];
    expect(refused.map(accepts)).toEqual([false, false, false, false, false]);
  });
});

describe("yourYearHidden", () => {
  it("accepts known parts once each, none and null, and refuses anything else", () => {
    for (const hidden of [null, [], ["own", "years"]]) {
      expect(acceptsHidden(hidden)).toBe(true);
    }
    for (const hidden of [["own", "own"], ["goals"], "own"]) {
      expect(acceptsHidden(hidden)).toBe(false);
    }
  });
});

const parseQuickActions = (quickActions: unknown) =>
  UpdateProfileRequest.safeParse({ quickActions }).success;
import { routes } from "./manifest.js";

/**
 * System audit slice 9: profile fields retired in part two and accepted-and-ignored for one
 * release. That release has happened and their columns are dropped, so the request refuses them.
 */
const RETIRED_PROFILE_FIELDS = {
  hasBuyToLet: true,
  buyToLetCount: 1,
  buyToLetPropertyValue: 165_000,
  buyToLetMonthlyRental: 875,
  buyToLetMortgageBalance: 92_000,
  buyToLetMortgageRate: 5.1,
  buyToLetMortgageType: "interest-only",
  monthlySavingsTarget: 300,
  savingsAllocationMode: "per_account",
  savingsDefaultInterestRate: 4.25,
  dashboardWidgetSizes: { accounts: "wide" },
  dashboardWidgetConfig: {},
};

/**
 * System audit slice 9 part three: profile fields whose only reader was the deleted mobile app.
 * PATCH accepted and ignored them for one release after PR 827; that release is out, so they are
 * now unknown keys like any other.
 */
const RETIRED_PART_THREE_FIELDS = {
  displayName: "Sam Taylor",
  hasSecondIncome: true,
};

const order = (dashboardWidgetOrder: unknown) =>
  UpdateProfileRequest.safeParse({ dashboardWidgetOrder }).success;

const avatar = (avatarUrl: string) => UpdateProfileRequest.safeParse({ avatarUrl }).success;

const parseUpdate = (body: unknown) => UpdateProfileRequest.safeParse(body).success;
const idList = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

describe("UpdateProfileRequest", () => {
  it("takes a picture address of 2,048 characters and no more (data-minimisation.md)", () => {
    // "https://a.b/" is 12 characters, so 2,036 more make 2,048.
    expect(avatar(`https://a.b/${"p".repeat(2036)}`)).toBe(true);
    expect(avatar(`https://a.b/${"p".repeat(2037)}`)).toBe(false);
  });

  it.each(Object.entries(RETIRED_PART_THREE_FIELDS))(
    "refuses %s as an unknown key now the one-release grace is over",
    (key, value) => {
      const parsed = UpdateProfileRequest.safeParse({ [key]: value });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map((issue) => issue.code)).toEqual(["unrecognized_keys"]);
    },
  );

  it("refuses an old-shaped payload that mixes displayName with current fields", () => {
    const parsed = UpdateProfileRequest.safeParse({
      displayName: null,
      secondIncomeMonthly: 400,
      annualSalary: 41_000,
    });
    expect(parsed.success).toBe(false);
  });

  it.each(Object.entries(RETIRED_PROFILE_FIELDS))(
    "refuses the retired field %s as an unknown key",
    (key, value) => {
      const parsed = UpdateProfileRequest.safeParse({ [key]: value });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues.map((issue) => issue.code)).toEqual(["unrecognized_keys"]);
    },
  );

  it("still accepts the current fields on their own", () => {
    const parsed = UpdateProfileRequest.safeParse({
      annualSalary: 41_000,
      housingStatus: "renting",
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts https and image data-URL avatars, rejects other schemes", () => {
    expect(avatar("https://example.com/a.png")).toBe(true);
    expect(avatar("data:image/png;base64,AAAA")).toBe(true);
    expect(avatar("http://example.com/a.png")).toBe(false);
    expect(avatar("data:text/html;base64,AAAA")).toBe(false);
    expect(avatar(`https://example.com/${"a".repeat(2048)}`)).toBe(false);
  });

  it("takes an avatar only when the value starts with https:// or an image data URL", () => {
    // The rule is "an https URL or a png, jpeg or webp data URL": the scheme must lead the value.
    expect(avatar("javascript:alert(1)//https://example.com")).toBe(false);
    expect(avatar("x-data:image/png;base64,AAAA")).toBe(false);
  });

  it("hands the handler names without surrounding spaces", () => {
    const parsed = UpdateProfileRequest.parse({ firstName: "  Sam  " });
    expect(parsed.firstName).toBe("Sam");
  });

  it("takes a section order of known sections, each once, and rejects anything else", () => {
    expect(order([])).toBe(true);
    expect(order(["tax", "debt", "accounts"])).toBe(true);
    expect(order(["debt", "mortgage", "savings", "pension", "tax", "budget", "accounts"])).toBe(
      true,
    );
    // Unknown, retired and repeated ids are refused, so a stored order only ever holds sections.
    expect(order(["tax", "forecast"])).toBe(false);
    expect(order(["retirement"])).toBe(false);
    expect(order(["tax", "debt", "tax"])).toBe(false);
  });

  it("allows null on nullable columns and rejects bad percentages", () => {
    expect(UpdateProfileRequest.safeParse({ annualSalary: null, firstName: null }).success).toBe(
      true,
    );
    expect(UpdateProfileRequest.safeParse({ pensionPercent: 101 }).success).toBe(false);
  });

  it("allows four decimal places on the pension rates only", () => {
    const parse = (patch: unknown) => UpdateProfileRequest.safeParse(patch).success;
    // £100 a month on £37,260: 100 × 12 / 37,260 = 3.2206% to four places.
    expect(parse({ pensionPercent: 3.2206 })).toBe(true);
    expect(parse({ pensionEmployerPercent: 3.2206 })).toBe(true);
    expect(parse({ pensionPercent: 3.22064 })).toBe(false);
    expect(parse({ pensionEmployerPercent: 100.0001 })).toBe(false);
    // Other percentages keep the two-place rule.
    expect(parse({ propertyOwnershipShare: 33.3333 })).toBe(false);
  });

  it("accepts 1 to 12 children for Child Benefit or null, and rejects 0, 13, fractions and text", () => {
    const accepted = [
      1,
      MAX_CHILD_BENEFIT_CHILDREN,
      null,
      0,
      MAX_CHILD_BENEFIT_CHILDREN + 1,
      1.5,
      "2",
    ].filter(
      (childBenefitChildren) => UpdateProfileRequest.safeParse({ childBenefitChildren }).success,
    );
    expect(accepted).toEqual([1, MAX_CHILD_BENEFIT_CHILDREN, null]);
  });

  it("reads a profile from an older server, which sends no number of children, as none saved", () => {
    const field = UserProfileResponse.pick({ childBenefitChildren: true });
    expect(field.parse({}).childBenefitChildren).toBeNull();
    expect(field.parse({ childBenefitChildren: 3 }).childBenefitChildren).toBe(3);
  });

  it("takes an account id or null for the tax pot, and reads an older server's profile as none", () => {
    const id = "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11";
    const accepted = [id, null, "", "savings", 3].filter(
      (taxPotAccountId) => UpdateProfileRequest.safeParse({ taxPotAccountId }).success,
    );
    expect(accepted).toEqual([id, null]);
    const field = UserProfileResponse.pick({ taxPotAccountId: true });
    expect(field.parse({}).taxPotAccountId).toBeNull();
    expect(field.parse({ taxPotAccountId: id }).taxPotAccountId).toBe(id);
  });

  it("takes true or false for payments on account in the tax pot, and reads an older server as off", () => {
    const accepted = [true, false, null, "true", 1].filter(
      (taxPotPaymentsOnAccount) =>
        UpdateProfileRequest.safeParse({ taxPotPaymentsOnAccount }).success,
    );
    expect(accepted).toEqual([true, false]);
    const field = UserProfileResponse.pick({ taxPotPaymentsOnAccount: true });
    expect(field.parse({}).taxPotPaymentsOnAccount).toBe(false);
    expect(field.parse({ taxPotPaymentsOnAccount: true }).taxPotPaymentsOnAccount).toBe(true);
  });

  it("accepts a check-in day from 1 to 31 or null, and rejects 0, 32 and fractions", () => {
    const parse = (checkInDay: unknown) => UpdateProfileRequest.safeParse({ checkInDay }).success;
    expect(parse(1)).toBe(true);
    expect(parse(31)).toBe(true);
    expect(parse(null)).toBe(true);
    expect(parse(0)).toBe(false);
    expect(parse(32)).toBe(false);
    expect(parse(15.5)).toBe(false);
  });

  it("accepts exactly three different known phone tabs or null, and rejects anything else", () => {
    const parse = parsePhoneTabs;
    expect(parse(["tax", "accounts", "mortgage"])).toBe(true);
    expect(parse(["retirement", "debt", "savings"])).toBe(true);
    expect(parse(null)).toBe(true);
    expect(UpdateProfileRequest.safeParse({}).success).toBe(true);
    // Wrong count on both sides of three.
    expect(parse(["accounts", "budget"])).toBe(false);
    expect(parse(["accounts", "budget", "takeHome", "tax"])).toBe(false);
    expect(parse([])).toBe(false);
    // A repeat, an unknown key (Home and More are fixed, never picked) and a wrong type.
    expect(parse(["accounts", "accounts", "budget"])).toBe(false);
    expect(parse(["accounts", "budget", "home"])).toBe(false);
    expect(parse(["accounts", "budget", "more"])).toBe(false);
    expect(parse("accounts,budget,tax")).toBe(false);
  });

  it("accepts none up to four different known quick actions or null, and rejects anything else", () => {
    const parse = parseQuickActions;
    expect(parse(null)).toBe(true);
    expect(parse([])).toBe(true);
    expect(parse(["logWork"])).toBe(true);
    expect(parse(["addSavingsAccount", "addPensionPot", "addDebt", "checkIn"])).toBe(true);
    // Five is one over the cap.
    expect(parse(["addSavingsAccount", "addPensionPot", "addDebt", "checkIn", "logWork"])).toBe(
      false,
    );
    // A repeat, an unknown key and wrong types.
    expect(parse(["checkIn", "checkIn"])).toBe(false);
    expect(parse(["addAccount", "accounts"])).toBe(false);
    expect(parse("addAccount")).toBe(false);
    expect(parse([3])).toBe(false);
  });

  it("accepts the net worth choices as booleans only, never null", () => {
    const parse = (body: unknown) => UpdateProfileRequest.safeParse(body).success;
    expect(parse({ netWorthCountsProperty: false, netWorthCountsStudentLoan: true })).toBe(true);
    expect(parse({ netWorthCountsStudentLoan: false })).toBe(true);
    expect(parse({ netWorthCountsProperty: null })).toBe(false);
    expect(parse({ netWorthCountsStudentLoan: "yes" })).toBe(false);
    expect(parse({ netWorthCountsPension: true })).toBe(true);
    expect(parse({ netWorthCountsPension: null })).toBe(false);
  });

  it("reads a missing pension choice from an older backend as counted, as it then was", () => {
    const parsed = UserProfileResponse.pick({ netWorthCountsPension: true }).parse({});
    expect(parsed.netWorthCountsPension).toBe(true);
    expect(
      UserProfileResponse.pick({ netWorthCountsPension: true }).parse({
        netWorthCountsPension: false,
      }).netWorthCountsPension,
    ).toBe(false);
  });

  it("accepts Breathing room's choices as lists of ids, or null to clear them", () => {
    expect(
      parseUpdate({ breathingRoomExcludedAccountIds: ["acc-1"], breathingRoomKeptIncomeIds: [] }),
    ).toBe(true);
    // A linked income line's id is made up, not a UUID.
    expect(parseUpdate({ breathingRoomKeptIncomeIds: ["linked:take_home"] })).toBe(true);
    expect(parseUpdate({ breathingRoomExcludedAccountIds: null })).toBe(true);
    expect(parseUpdate({ breathingRoomKeptIncomeIds: [""] })).toBe(false);
    expect(parseUpdate({ breathingRoomKeptIncomeIds: [3] })).toBe(false);
    expect(parseUpdate({ breathingRoomExcludedAccountIds: "acc-1" })).toBe(false);
    // 200 ids is the most; 201 is refused.
    expect(parseUpdate({ breathingRoomExcludedAccountIds: idList(200) })).toBe(true);
    expect(parseUpdate({ breathingRoomExcludedAccountIds: idList(201) })).toBe(false);
  });

  it("reads missing Breathing room choices from an older backend as none, as it then was", () => {
    const pick = UserProfileResponse.pick({
      breathingRoomExcludedAccountIds: true,
      breathingRoomKeptIncomeIds: true,
    });
    expect(pick.parse({})).toEqual({
      breathingRoomExcludedAccountIds: [],
      breathingRoomKeptIncomeIds: [],
    });
    expect(
      pick.parse({ breathingRoomExcludedAccountIds: ["a"], breathingRoomKeptIncomeIds: ["b"] }),
    ).toEqual({ breathingRoomExcludedAccountIds: ["a"], breathingRoomKeptIncomeIds: ["b"] });
  });

  it("accepts a Breathing room target of 1 to 120 whole months, or null, and reads none as null", () => {
    expect([1, 120, null].map((n) => parseUpdate({ breathingRoomTargetMonths: n }))).toEqual([
      true,
      true,
      true,
    ]);
    expect([0, 121, 1.5, "6"].map((n) => parseUpdate({ breathingRoomTargetMonths: n }))).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(UserProfileResponse.pick({ breathingRoomTargetMonths: true }).parse({})).toEqual({
      breathingRoomTargetMonths: null,
    });
  });

  it("accepts living with family or friends, with £0 or no amount, and rejects unknown statuses", () => {
    const parse = (body: unknown) => UpdateProfileRequest.safeParse(body).success;
    expect(parse({ housingStatus: "living_with_family" })).toBe(true);
    expect(parse({ housingStatus: "living_with_family", monthlyHousingCost: 0 })).toBe(true);
    expect(parse({ housingStatus: "living_with_family", monthlyHousingCost: null })).toBe(true);
    expect(parse({ housingStatus: null })).toBe(true);
    expect(parse({ housingStatus: "castle" })).toBe(false);
    expect(HousingStatus.options).toEqual([
      "renting",
      "mortgage",
      "own_outright",
      "living_with_family",
    ]);
  });
});

describe("UpdateChecklistRequest", () => {
  it("requires a step and a boolean", () => {
    expect(UpdateChecklistRequest.safeParse({ step: "profile", completed: true }).success).toBe(
      true,
    );
    expect(UpdateChecklistRequest.safeParse({ step: "profile", completed: "yes" }).success).toBe(
      false,
    );
  });

  it("accepts a dismissal on its own, never mixed with a step (decision 13)", () => {
    expect(UpdateChecklistRequest.safeParse({ dismissed: true }).success).toBe(true);
    expect(UpdateChecklistRequest.safeParse({ dismissed: true, step: "budget" }).success).toBe(
      false,
    );
    expect(UpdateChecklistRequest.safeParse({ step: "budget" }).success).toBe(false);
    expect(UpdateChecklistRequest.safeParse({}).success).toBe(false);
  });

  it("refuses a done flag with no step to apply it to", () => {
    expect(UpdateChecklistRequest.safeParse({ completed: true }).success).toBe(false);
  });

  it("refuses a dismissal mixed with a done flag (decision 13: a dismissal comes on its own)", () => {
    expect(UpdateChecklistRequest.safeParse({ dismissed: true, completed: false }).success).toBe(
      false,
    );
  });
});

describe("DeleteUserRequest and DeleteUserResponse (BE-04)", () => {
  it("accepts only the exact DELETE phrase and no extra keys", () => {
    expect(DeleteUserRequest.safeParse({ confirmation: DELETE_USER_CONFIRMATION }).success).toBe(
      true,
    );
    expect(DeleteUserRequest.safeParse({ confirmation: "delete" }).success).toBe(false);
    expect(DeleteUserRequest.safeParse({ confirmation: "RESET" }).success).toBe(false);
    expect(DeleteUserRequest.safeParse({}).success).toBe(false);
    expect(DeleteUserRequest.safeParse({ confirmation: "DELETE", userId: "x" }).success).toBe(
      false,
    );
  });

  it("has exactly two outcomes", () => {
    expect(DeleteUserResponse.safeParse({ status: "deleted" }).success).toBe(true);
    expect(DeleteUserResponse.safeParse({ status: "identity_pending" }).success).toBe(true);
    expect(DeleteUserResponse.safeParse({ status: "failed" }).success).toBe(false);
  });
});

describe("terms acceptance contract", () => {
  const pair = { termsVersion: "0.1", privacyNoticeVersion: "0.2" };

  it("takes the two page versions and nothing else", () => {
    expect(AcceptTermsRequest.safeParse(pair).success).toBe(true);
    expect(AcceptTermsRequest.safeParse({ ...pair, termsVersion: "10.12" }).success).toBe(true);
    expect(AcceptTermsRequest.safeParse({ termsVersion: "0.1" }).success).toBe(false);
    expect(AcceptTermsRequest.safeParse({ ...pair, termsVersion: "2026-11-01" }).success).toBe(
      false,
    );
    expect(AcceptTermsRequest.safeParse({ ...pair, privacyNoticeVersion: "I agree" }).success).toBe(
      false,
    );
    expect(AcceptTermsRequest.safeParse({ ...pair, userId: "x" }).success).toBe(false);
    expect(AcceptTermsRequest.safeParse({ version: "0.1" }).success).toBe(false);
  });

  it("answers the pair and whether this call recorded it", () => {
    expect(AcceptTermsResponse.safeParse({ ...pair, recorded: true }).success).toBe(true);
    expect(AcceptTermsResponse.safeParse({ ...pair, recorded: false }).success).toBe(true);
    expect(AcceptTermsResponse.safeParse(pair).success).toBe(false);
  });

  it("describes the status with both pages", () => {
    const page = {
      version: "0.1",
      updated: "25 November 2026",
      effectiveFrom: "2026-11-25",
      path: "/terms",
      changed: false,
    };
    const status = {
      required: true,
      agreed: false,
      firstTime: true,
      terms: page,
      privacyNotice: { ...page, version: "0.2", path: "/privacy" },
    };
    expect(TermsStatusResponse.safeParse(status).success).toBe(true);
    expect(
      TermsStatusResponse.safeParse({ ...status, terms: { ...page, effectiveFrom: "25/11/2026" } })
        .success,
    ).toBe(false);
    expect(TermsStatusResponse.safeParse({ ...status, consent: true }).success).toBe(false);
  });

  it("puts both routes on the user-owned profile group", () => {
    expect(routes.profile.acceptTerms).toMatchObject({
      method: "POST",
      path: "user-profile/terms-acceptance",
      auth: "user",
      ownership: "user",
    });
    expect(routes.profile.acceptTerms.body).toBe(AcceptTermsRequest);
    expect(routes.profile.acceptTerms.response).toBe(AcceptTermsResponse);
    expect(routes.profile.termsStatus).toMatchObject({
      method: "GET",
      path: "user-profile/terms-acceptance",
      auth: "user",
      ownership: "user",
    });
    expect(routes.profile.termsStatus.response).toBe(TermsStatusResponse);
  });

  it("lists the terms error codes and drops the retired one", () => {
    expect(ERROR_CODES).toContain("terms_not_accepted");
    expect(ERROR_CODES).toContain("terms_version_mismatch");
    expect(ERROR_CODES).toContain("account_deletion_unavailable");
    expect(ERROR_CODES).not.toContain("terms_not_configured");
  });
});

describe("AccountExportDocument (BE-04)", () => {
  const empty = {
    schemaVersion: ACCOUNT_EXPORT_SCHEMA_VERSION,
    exportedAt: "2026-11-14T09:00:00.000Z",
    userId: "user_01HZX3Q9V7C2M8N4P6R0S5T1WA",
    notes: ["a note"],
    profile: null,
    retirementPlan: null,
    accounts: [],
    accountDetails: [],
    transactions: [],
    bankConnections: [],
    bankOAuthStates: [],
    budgetEntries: [],
    taxRecords: [],
    snapshotCheckins: [],
    importBatches: [],
    mcpTokens: [],
    agentAuditEvents: [],
    idempotencyKeys: [],
    auditEvents: [],
    consents: [],
    termsAcceptances: [],
    invoicingSettings: [],
    workLogEntries: [],
    invoices: [],
    feedbackReports: [],
  };

  it("accepts an empty export and requires every section", () => {
    expect(AccountExportDocument.safeParse(empty).success).toBe(true);
    const { accounts: _accounts, ...missing } = empty;
    expect(AccountExportDocument.safeParse(missing).success).toBe(false);
    expect(AccountExportDocument.safeParse({ ...empty, schemaVersion: 2 }).success).toBe(false);
  });

  it("has one section schema per data key, in document order", () => {
    const docKeys = Object.keys(AccountExportDocument.shape).filter(
      (k) => !["schemaVersion", "exportedAt", "userId", "notes"].includes(k),
    );
    expect(Object.keys(ACCOUNT_EXPORT_SECTIONS)).toEqual(docKeys);
  });

  it("rejects secrets: an MCP token hash or a bank access or refresh token is an unknown key", () => {
    const token = {
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Claude",
      tokenPrefix: "flp_abcd",
      scopes: ["mcp:read:anonymized"],
      anonymizeInstitutions: true,
      expiresAt: null,
      lastUsedAt: null,
      totalToolCalls: 0,
      revokedAt: null,
      createdAt: "2026-11-14T09:00:00.000Z",
    };
    expect(AccountExportMcpToken.safeParse(token).success).toBe(true);
    expect(AccountExportMcpToken.safeParse({ ...token, tokenHash: "x" }).success).toBe(false);
    const connection = {
      id: "123e4567-e89b-12d3-a456-426614174001",
      institutionId: "monzo",
      institutionName: "Monzo",
      status: "connected",
      authType: "oauth",
      expiresAt: null,
      lastSyncedAt: "2026-11-14T09:00:00.000Z",
      createdAt: "2026-11-14T09:00:00.000Z",
      updatedAt: "2026-11-14T09:00:00.000Z",
    };
    expect(AccountExportBankConnection.safeParse(connection).success).toBe(true);
    for (const secret of ["accessToken", "refreshToken"]) {
      expect(AccountExportBankConnection.safeParse({ ...connection, [secret]: "x" }).success).toBe(
        false,
      );
    }
  });

  it("carries a bank consent's institution and expiry only, never its state hash or verifier", () => {
    // docs/legal/data-map.md: bankOAuthStates hold "institution and expiry only".
    const consent = {
      id: "123e4567-e89b-12d3-a456-426614174002",
      institutionId: "monzo",
      expiresAt: "2026-11-14T09:10:00.000Z",
      createdAt: "2026-11-14T09:00:00.000Z",
    };
    expect(AccountExportBankOAuthState.safeParse(consent).success).toBe(true);
    for (const secret of ["stateHash", "codeVerifier"]) {
      expect(AccountExportBankOAuthState.safeParse({ ...consent, [secret]: "x" }).success).toBe(
        false,
      );
    }
  });

  it("carries audit event identifiers and counts in its metadata", () => {
    // BE-06 audit metadata: identifiers and counts (text, numbers, flags and id lists), no amounts.
    const event = {
      id: "123e4567-e89b-12d3-a456-426614174003",
      action: "bank_consent_revoke",
      actorType: "user",
      targetId: null,
      requestId: null,
      metadata: { revoked: 1, unsupported: true, institutionIds: ["monzo"], code: "ok" },
      createdAt: "2026-11-14T09:00:00.000Z",
    };
    expect(AccountExportAuditEvent.safeParse(event).success).toBe(true);
  });
});
