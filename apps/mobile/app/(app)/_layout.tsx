import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { ACCOUNT, HISTORY } from "@flump/copy/accounts";
import { SET_UP_START } from "@flump/copy/aiSetUp";
import { BUSINESS_PAGE } from "@flump/copy/business";
import { APP_SEARCH } from "@flump/copy/help/appSearch";
import { HEADER } from "@flump/copy/onboarding";
import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import { YOUR_YEAR } from "@flump/copy/yourYear";
import { Stack } from "expo-router";
import type { ReactElement } from "react";
import { renderAppAskSection } from "../../src/components/AskSection/AskSection";
import { HOME_TITLE } from "../../src/copy/brand";
import { CHECK_IN } from "../../src/copy/checkIn";
import { CountryProvider } from "../../src/data/CountryProvider";
import { useCheckInReminderSync } from "../../src/features/check-in/useCheckInReminderSync";
import { useDateReminderSync } from "../../src/features/reminders/useDateReminderSync";
import { opensInExample, useExample } from "../../src/navigation/exampleMode";
import { useTabsForLinks } from "../../src/navigation/linkedTab";
import { PageHelpAskContext } from "../../src/navigation/pageHelpAsk";
import { usePhoneTabs } from "../../src/navigation/phoneTabs";
import { useSharedGroupWithoutAccount } from "../../src/navigation/sharedGroupPages";
import { SidebarFrame } from "../../src/navigation/sidebarFrame";
import { useSignedInStackOptions } from "../../src/navigation/signedInStackOptions";
import { SpacesProvider } from "../../src/navigation/spaces";
import { useRememberPages } from "../../src/navigation/useRememberPages";
import { DisplayCurrencyProvider } from "../../src/screens/DisplayCurrencyProvider/DisplayCurrencyProvider";
import { ExampleNotice } from "../../src/screens/ExampleNotice/ExampleNotice";
import { HideAmountsProvider } from "../../src/screens/HideAmountsProvider/HideAmountsProvider";
import { SessionGate } from "../../src/screens/SessionGate/SessionGate";
import { useHomeWidgetSync } from "../../src/widgets/useHomeWidgetSync";
import { useWidgetFiguresOn, useWidgetFiguresSync } from "../../src/widgets/useWidgetFiguresSync";

/**
 * The tabs sit under every page, so a page opened cold by a `flump://` link still has Back to them
 * (and the tab bar beneath). `anchor` replaces the deprecated `initialRouteName`, whose dev warning
 * banner covered the tab bar on Android.
 */
export const unstable_settings = { anchor: "(tabs)" };

function RemindersBridge() {
  useCheckInReminderSync();
  useDateReminderSync();
  return null;
}

function HomeWidgetBridge() {
  useHomeWidgetSync();
  return useWidgetFiguresOn() ? <WidgetFiguresBridge /> : null;
}

function WidgetFiguresBridge() {
  useWidgetFiguresSync();
  return null;
}

/** What Expo Router hands a screen's layout, which it types only by its navigator. */
interface LayoutProps {
  readonly route: { readonly name: string };
  readonly navigation: { goBack: () => void };
  readonly children: ReactElement;
}

/**
 * The tabs and the pages they open. Apart from the layout, because its headers ask whether the
 * sidebar shows, which only something inside `SidebarFrame` can be told: read in the layout itself
 * the answer was always no, and a sidebar row's own page kept its Back.
 */
function SignedInStack() {
  const { features, profile } = usePhoneTabs();
  const example = useExample();
  useTabsForLinks();
  useRememberPages();
  const screenOptions = useSignedInStackOptions(features, profile.data);
  return (
    <Stack
      screenOptions={screenOptions}
      screenLayout={({ route, navigation, children }: LayoutProps) =>
        example === null || opensInExample(route.name) ? (
          <>{children}</>
        ) : (
          <ExampleNotice
            onCreateAccount={example.createAccount}
            onKeepLooking={() => navigation.goBack()}
          />
        )
      }
    >
      {/* The title is what iOS's back button on the next screen reads. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: HOME_TITLE }} />
      <Stack.Screen name="check-in" options={{ title: CHECK_IN.title }} />
      {/* One copy: opened again from a page over it, it comes to the front as it was left. */}
      <Stack.Screen name="onboarding" dangerouslySingular options={{ title: HEADER.title }} />
      <Stack.Screen
        name="ai-set-up"
        dangerouslySingular
        options={{ title: SET_UP_START.file.title }}
      />
      <Stack.Screen name="accounts/history" options={{ title: HISTORY.title }} />
      <Stack.Screen name="accounts/your-year" options={{ title: YOUR_YEAR.title }} />
      {/* The page sets the account's name once it is known. */}
      <Stack.Screen name="accounts/[id]" options={{ title: ACCOUNT.titleFallback }} />
      <Stack.Screen name="accounts/new" options={{ title: ACCOUNT_FORM.addTitle }} />
      <Stack.Screen name="accounts/[id]/edit" options={{ title: ACCOUNT_FORM.editTitle }} />
      <Stack.Screen name="page/[key]" />
      {/* The page sets the tool's name. */}
      <Stack.Screen name="calculators/[slug]" />
      {/* The business has its own tabs and header. One copy, so a link never piles up a second. */}
      <Stack.Screen
        name="business"
        dangerouslySingular
        options={{ headerShown: false, title: BUSINESS_PAGE.title }}
      />
      <Stack.Screen name="split" options={{ title: SPLIT_COSTS_PAGE.title }} />
      <Stack.Screen name="search" options={{ headerShown: false, title: APP_SEARCH.title }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

/**
 * Everything signed in (E12 S4, plan 9.7): the gate shows the screen for the session's state, and
 * while someone is signed in, the tabs with the pages they open on top. Hide amounts' choice
 * (E12 S18) is read here, inside the gate, before the first signed-in frame; never at the root.
 * On a tablet-wide window the sidebar sits beside the stack (`SidebarFrame`, tablet plan piece 2),
 * so it stays while pages are pushed. A shared expense group needs no account, so with nobody signed
 * in the gate shows it in place of the sign-in screen. Signed in, the page help can draw "Ask about this page".
 */
export default function SignedInLayout() {
  const sharedGroup = useSharedGroupWithoutAccount();
  return (
    <SessionGate sharedGroup={sharedGroup}>
      <RemindersBridge />
      <DisplayCurrencyProvider>
        {/* Inside the currency: the widgets' figures are worded in it. */}
        <HomeWidgetBridge />
        <HideAmountsProvider>
          <CountryProvider>
            <PageHelpAskContext.Provider value={renderAppAskSection}>
              <SpacesProvider>
                <SidebarFrame>
                  <SignedInStack />
                </SidebarFrame>
              </SpacesProvider>
            </PageHelpAskContext.Provider>
          </CountryProvider>
        </HideAmountsProvider>
      </DisplayCurrencyProvider>
    </SessionGate>
  );
}
