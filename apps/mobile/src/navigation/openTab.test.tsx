import { userEvent } from "@testing-library/react-native";
import type { Href } from "expo-router";
import { router as appRouter, Redirect, Stack, Tabs, useLocalSearchParams } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import { Button } from "../components/Button/Button";
import { Text } from "../components/Text/Text";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { useOpenTab } from "./openTab";

/**
 * `useOpenTab` under a stack like the app's: `(app)` holds the tabs and one page stacked over them.
 * Each screen shows its params, so a test can see that `?setup=common` and `?edit=1` arrive.
 */
function OpenButton({ href, label }: { href: Href; label: string }) {
  const openTab = useOpenTab();
  return <Button label={label} onPress={() => openTab(href)} />;
}

function TabScreen({ name }: { name: string }) {
  const params = useLocalSearchParams();
  return (
    <>
      <Text>{`${name} ${JSON.stringify(params)}`}</Text>
      <OpenButton href={{ pathname: "/budget", params: { setup: "common" } }} label="Budget" />
      <OpenButton href={{ pathname: "/pay", params: { edit: "1" } }} label="Pay" />
    </>
  );
}

async function open(initialUrl: string) {
  return renderRouter(
    {
      _layout: () => (
        <ThemeProvider scheme="light">
          <Stack screenOptions={{ headerShown: false }} />
        </ThemeProvider>
      ),
      "(app)/_layout": {
        default: () => <Stack screenOptions={{ headerShown: false }} />,
        unstable_settings: { anchor: "(tabs)" },
      },
      "(app)/(tabs)/_layout": () => (
        // expo-router 58 shows only the screens a tabs layout declares.
        <Tabs screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="budget" />
          <Tabs.Screen name="pay" />
        </Tabs>
      ),
      "(app)/(tabs)/index": () => <TabScreen name="home" />,
      "(app)/(tabs)/budget": () => <TabScreen name="budget" />,
      "(app)/(tabs)/pay": () => <TabScreen name="pay" />,
      "(app)/profile": () => <TabScreen name="profile" />,
      "auth/callback": () => <Redirect href="/" />,
    },
    { initialUrl },
  );
}

/** The focused `(app)` stack's route names, bottom first. */
function appStack(router: Awaited<ReturnType<typeof open>>): Array<string> {
  interface Node {
    readonly name?: string;
    readonly state?: { readonly index?: number; readonly routes: ReadonlyArray<Node> };
  }
  const find = (node: Node | undefined): Node | undefined => {
    if (!node || node.name === "(app)") {
      return node;
    }
    const routes = node.state?.routes ?? [];
    return find(routes[node.state?.index ?? routes.length - 1]);
  };
  const root = router.getRouterState() as Node["state"] | undefined;
  return find({ state: root })?.state?.routes.map((r) => r.name ?? "") ?? [];
}

describe("useOpenTab", () => {
  beforeEach(() => jest.useRealTimers());

  it("from a page stacked over the tabs: back to the one set of tabs, with the tab's params", async () => {
    const router = await open("/profile");
    expect(appStack(router)).toEqual(["(tabs)", "profile"]);
    await userEvent.setup().press(screen.getByRole("button", { name: "Budget" }));
    expect(router.getPathname()).toBe("/budget");
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(await screen.findByText('budget {"setup":"common"}')).toBeOnTheScreen();
  });

  it("from the stacked page to a tab already open: its params still arrive", async () => {
    const router = await open("/pay");
    await act(async () => appRouter.push("/profile"));
    expect(appStack(router)).toEqual(["(tabs)", "profile"]);
    await userEvent.setup().press(await screen.findByRole("button", { name: "Pay" }));
    expect(router.getPathname()).toBe("/pay");
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(await screen.findByText('pay {"edit":"1"}')).toBeOnTheScreen();
  });

  it("on a tab with history in the root stack (canDismiss is true): switches tabs", async () => {
    const router = await open("/");
    await act(async () => appRouter.push("/auth/callback"));
    expect(appRouter.canDismiss()).toBe(true);
    await userEvent.setup().press(await screen.findByRole("button", { name: "Pay" }));
    expect(router.getPathname()).toBe("/pay");
    expect(appStack(router)).toEqual(["(tabs)"]);
    expect(await screen.findByText('pay {"edit":"1"}')).toBeOnTheScreen();
  });
});
