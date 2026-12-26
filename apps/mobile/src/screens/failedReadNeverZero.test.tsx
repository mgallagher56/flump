// At the root of screens/ as it spans every read screen: each read failing on each screen.
import { act, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Money } from "../components/Money/Money";
import { fail, fakeApi, fakePage, withApi } from "../data/fakeApi";
import type { FakeRoute } from "../data/fakeApi";
import { household, NOW, routes } from "../features/check-in/checkInTestData";
import { ownerRetirementHousehold } from "../features/retirement/retirementTestData";
import { SELF_EMPLOYED, TRADING } from "../features/tax/selfAssessmentTestData";
import { ShellContext } from "../navigation/shell";
import type { Shell } from "../navigation/shell";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { AccountDetail } from "./AccountDetail/AccountDetail";
import { AccountFormScreen } from "./AccountForm/AccountForm";
import { Accounts } from "./Accounts/Accounts";
import { Budget } from "./Budget/Budget";
import { CheckIn } from "./CheckIn/CheckIn";
import { ClearView } from "./ClearView/ClearView";
import { ConnectAi } from "./ConnectAi/ConnectAi";
import { Debt } from "./Debt/Debt";
import { Home } from "./Home/Home";
import { Invoicing } from "./Invoicing/Invoicing";
import { Mortgage } from "./Mortgage/Mortgage";
import { MortgageEstimates } from "./MortgageEstimates/MortgageEstimates";
import { NetWorthHistory } from "./NetWorthHistory/NetWorthHistory";
import { Onboarding } from "./Onboarding/Onboarding";
import { Pay } from "./Pay/Pay";
import { Pension } from "./Pension/Pension";
import { Retirement } from "./Retirement/Retirement";
import { Savings } from "./Savings/Savings";
import { SelfAssessment } from "./SelfAssessment/SelfAssessment";
import { SelfAssessmentSource } from "./SelfAssessmentSource/SelfAssessmentSource";
import { SettingsPreferences } from "./SettingsPreferences/SettingsPreferences";
import { SettingsProfile } from "./SettingsProfile/SettingsProfile";
import { YourYear } from "./YourYear/YourYear";

const ORIGIN = "https://m.test.invalid";
const LINK = { url: "https://app.test.invalid/app/test", exact: true } as const;
const SHELL: Shell = {
  offline: false,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: ORIGIN,
  webAppOrigin: "https://app.test.invalid",
};

const noop = () => undefined;

/** The rendered tree as text, omitting RefreshControl and React internals. */
function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "refreshControl" || key === "_owner") {
      return;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) {
        return;
      }
      seen.add(value);
    }
    return value;
  });
}

interface ScreenCase {
  name: string;
  reads: ReadonlyArray<string>;
  errorTestID: string;
  baseRoutes: () => Record<string, FakeRoute>;
  element: () => ReactElement;
}

const CHECK_IN_READS = [
  "GET /accounts",
  "GET /account-details",
  "GET /user-profile",
  "GET /snapshots/check-ins",
] as const;

const owner = () => ownerRetirementHousehold();
const checkInHousehold = () => household();
const taxRoutes = () => ({
  "GET /user-profile": () => SELF_EMPLOYED,
  "GET /tax-records": () => TRADING,
  "GET /accounts": () => [],
});

const SCREENS: ReadonlyArray<ScreenCase> = [
  {
    name: "Home",
    reads: [...CHECK_IN_READS, "GET /budget-entries"],
    errorTestID: "home-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Home
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenCheckIn={noop}
        onOpenImports={noop}
        onOpenHistory={noop}
        onOpenAccounts={noop}
        onOpenConnectAi={noop}
        onOpenPlan={noop}
        onAddAccount={noop}
        onAddEstimate={noop}
        onAddBudget={noop}
        onOpenCard={noop}
        onOpenExtraCard={jest.fn()}
        onOpenSetupStep={noop}
        onFinishSetup={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "ClearView",
    reads: [...CHECK_IN_READS, "GET /budget-entries"],
    errorTestID: "clear-view-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <ClearView
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenCheckIn={noop}
        onOpenAccounts={noop}
        onOpenBudget={noop}
        onAddAccount={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Accounts",
    reads: CHECK_IN_READS,
    errorTestID: "accounts-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Accounts
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenAccount={noop}
        onUpdateBalance={noop}
        onEditAccount={noop}
        onAddAccount={noop}
        onAddEstimate={noop}
        onOpenHistory={noop}
        onOpenCheckIn={noop}
        onChangeWhatCounts={noop}
        onOpenSavings={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "AccountDetail",
    reads: CHECK_IN_READS,
    errorTestID: "account-detail-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <AccountDetail
        id={checkInHousehold().idOf("Mortgage")}
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenOwnerPage={noop}
        onBackToAccounts={noop}
        onEdit={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "AccountFormScreen",
    reads: ["GET /accounts"],
    errorTestID: "account-form-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <AccountFormScreen
        open={{ kind: "edit", id: checkInHousehold().idOf("Mortgage") }}
        offline={false}
        onSaved={noop}
        onDeleted={noop}
        onCancel={noop}
        onBackToAccounts={noop}
      />
    ),
  },
  {
    name: "NetWorthHistory",
    reads: CHECK_IN_READS,
    errorTestID: "history-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <NetWorthHistory
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenCheckIn={noop}
        onAddAccount={noop}
        onOpenYourYear={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "YourYear",
    reads: CHECK_IN_READS,
    errorTestID: "your-year-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => <YourYear onSignOut={noop} marketingOrigin={ORIGIN} now={NOW} />,
  },
  {
    name: "CheckIn",
    reads: CHECK_IN_READS,
    errorTestID: "check-in-load-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <CheckIn marketingOrigin={ORIGIN} onAddAccount={noop} onClose={noop} now={NOW} />
    ),
  },
  {
    name: "Budget",
    reads: [...CHECK_IN_READS, "GET /budget-entries"],
    errorTestID: "budget-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Budget
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenAccounts={noop}
        onOpenMortgage={noop}
        onOpenAccount={noop}
        onAddSalary={noop}
        onOpenGuide={noop}
        onOpenPlans={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Debt",
    reads: [...CHECK_IN_READS, "GET /budget-entries"],
    errorTestID: "debt-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Debt
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenCalculators={noop}
        onAddDebt={noop}
        onEditDebt={noop}
        onOpenAccount={noop}
        onOpenGoalsInOrder={noop}
        onOpenPayoffMonth={noop}
        onOpenBudget={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Mortgage",
    reads: CHECK_IN_READS,
    errorTestID: "mortgage-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Mortgage
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        links={{ btlProperties: LINK }}
        onOpenOverpayOrSave={noop}
        onOpenEstimates={noop}
        onAddMortgage={noop}
        onOpenAccounts={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "MortgageEstimates",
    reads: [...CHECK_IN_READS, "GET /budget-entries"],
    errorTestID: "mortgage-estimates-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <MortgageEstimates
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenPay={noop}
        onOpenBudget={noop}
        onOpenRateChange={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Savings",
    reads: CHECK_IN_READS,
    errorTestID: "savings-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Savings
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenEstimates={noop}
        onAddAccount={noop}
        onEditAccount={noop}
        onOpenAccount={noop}
        onOpenGoalsInOrder={noop}
        onOpenBreathingRoom={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Pension",
    reads: CHECK_IN_READS,
    errorTestID: "pension-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Pension
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenPayDetails={noop}
        onAddPot={noop}
        onEditPot={noop}
        onOpenRetirement={noop}
        onOpenSelfAssessment={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Retirement",
    reads: [...CHECK_IN_READS, "GET /budget-entries", "GET /retirement-plan"],
    errorTestID: "retirement-error",
    baseRoutes: () => {
      const h = owner();
      return routes(h, { "GET /retirement-plan": () => ({ plan: h.plan }) });
    },
    element: () => (
      <Retirement
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onAddBirthYear={noop}
        onOpenPension={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Pay",
    reads: ["GET /user-profile"],
    errorTestID: "pay-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <Pay
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenProfile={noop}
        onOpenPension={noop}
        onOpenSavings={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "SelfAssessment",
    reads: ["GET /user-profile", "GET /tax-records", "GET /accounts"],
    errorTestID: "self-assessment-error",
    baseRoutes: taxRoutes,
    element: () => (
      <SelfAssessment
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenSource={noop}
        onOpenPay={noop}
        onOpenAccounts={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "SelfAssessmentSource",
    reads: ["GET /user-profile", "GET /tax-records", "GET /accounts"],
    errorTestID: "self-assessment-source-error",
    baseRoutes: taxRoutes,
    element: () => (
      <SelfAssessmentSource
        source="self-employed"
        yearParam="2026-27"
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenSource={noop}
        onOpenPay={noop}
        onOpenAccounts={noop}
        onOpenInvoicing={noop}
        now={NOW}
      />
    ),
  },
  {
    name: "Invoicing",
    reads: ["GET /invoicing/settings", "GET /work-logs", "GET /invoices"],
    errorTestID: "invoicing-error",
    baseRoutes: () => ({
      "GET /invoicing/settings": () => ({
        settings: {
          id: null,
          defaultHourlyRate: null,
          businessName: null,
          businessAddress: null,
          businessEmail: null,
          vatNumber: null,
          invoicePrefix: "INV-",
          nextInvoiceSequence: 1,
          defaultPaymentTermsDays: 30,
          createdAt: null,
          updatedAt: null,
        },
      }),
      "GET /work-logs": () => fakePage({ entries: [], nextCursor: null }, null),
      "GET /invoices": () => fakePage({ invoices: [], nextCursor: null }, null),
      "GET /user-profile": () => SELF_EMPLOYED,
      "GET /tax-records": () => [],
      "GET /accounts": () => [],
    }),
    element: () => (
      <Invoicing onSignOut={noop} marketingOrigin={ORIGIN} onOpenSelfAssessment={noop} now={NOW} />
    ),
  },
  {
    name: "SettingsProfile",
    reads: ["GET /user-profile"],
    errorTestID: "settings-profile-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <SettingsProfile
        offline={false}
        onRetry={noop}
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onEditPayDetails={noop}
        onChangeEmail={noop}
        onOpenSecurity={noop}
      />
    ),
  },
  {
    name: "SettingsPreferences",
    reads: ["GET /user-profile"],
    errorTestID: "settings-preferences-error",
    baseRoutes: () => routes(checkInHousehold()),
    element: () => (
      <SettingsPreferences
        offline={false}
        onRetry={noop}
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onOpenPlus={noop}
      />
    ),
  },
  {
    name: "Onboarding",
    reads: ["GET /user-profile"],
    errorTestID: "onboarding-error",
    baseRoutes: () => ({
      "GET /user-profile": () => ({ onboardingCompleted: false }),
    }),
    element: () => (
      <Onboarding
        offline={false}
        onSignOut={noop}
        marketingOrigin={ORIGIN}
        onFinished={noop}
        onGoStraightTo={() => true}
        onSavedAndExit={noop}
        onAlreadyFinished={noop}
        onLeave={noop}
      />
    ),
  },
  {
    name: "ConnectAi",
    reads: ["GET /mcp-tokens"],
    errorTestID: "connect-ai-error",
    baseRoutes: () => ({ "GET /mcp-tokens": () => [] }),
    element: () => (
      <ConnectAi
        offline={false}
        onRetry={noop}
        onSignOut={noop}
        onOpenImports={noop}
        marketingOrigin={ORIGIN}
      />
    ),
  },
];

const CASES = SCREENS.flatMap((s) =>
  s.reads.map((failingRead) => ({
    label: `${s.name} when ${failingRead} fails`,
    screenCase: s,
    failingRead,
  })),
);

// A warm-up render before the timed cases: the first screen a Jest worker renders pays one-off
// set-up costs (modules required on first use, first formatters) that can outrun one case's
// timeout, so the cases below each time only their own screen.
beforeAll(async () => {
  const api = fakeApi(routes(checkInHousehold()));
  const { ui } = withApi(
    <ThemeProvider scheme="light">
      <ShellContext.Provider value={SHELL}>
        <Pay
          onSignOut={noop}
          marketingOrigin={ORIGIN}
          onOpenProfile={noop}
          onOpenPension={noop}
          onOpenSavings={noop}
          now={NOW}
        />
      </ShellContext.Provider>
    </ThemeProvider>,
    api.client,
  );
  await render(ui);
  await screen.findByTestId("pay");
  await screen.unmount();
}, 30_000);

describe("failed read never shows £0", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("the tree text finds a £0 that is drawn, so its absence below means something", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Money value={0} />
      </ThemeProvider>,
    );
    expect(treeText()).toContain("£0");
  });

  it.each(CASES)(
    "$label shows its error state and never £0",
    async ({ screenCase, failingRead }) => {
      const api = fakeApi({
        ...screenCase.baseRoutes(),
        [failingRead]: () => fail("unavailable", 503, "service_unavailable"),
      });
      const { ui } = withApi(
        <ThemeProvider scheme="light">
          <ShellContext.Provider value={SHELL}>{screenCase.element()}</ShellContext.Provider>
        </ThemeProvider>,
        api.client,
      );
      await render(ui);
      await act(async () => jest.advanceTimersByTimeAsync(10_000));
      expect(screen.getByTestId(screenCase.errorTestID)).toBeOnTheScreen();
      expect(treeText()).not.toContain("£0");
    },
  );
});
