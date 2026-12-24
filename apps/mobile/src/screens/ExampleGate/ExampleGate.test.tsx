import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Text } from "../../components/Text/Text";
import { ApiProvider } from "../../data/ApiProvider";
import { fakeApi, testQueryClient } from "../../data/fakeApi";
import { fakeApp, renderWithSession } from "../../testing/fakeAppSession";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ExampleGate } from "./ExampleGate";

const gate: ReactNode = (
  <ExampleGate
    pages={null}
    signIn={(onLookAround) => <Text>{onLookAround ? "offered" : "not offered"}</Text>}
    onCreateAccount={jest.fn()}
  />
);

async function show(features: ReadonlyArray<FeatureKey>) {
  const api = fakeApi({ "GET /features/public": () => ({ features }) });
  await renderWithSession(
    <ApiProvider client={api.client} queryClient={testQueryClient()} signedIn={false}>
      {gate}
    </ApiProvider>,
    fakeApp({ status: "signedOut", notice: null }),
  );
  await waitFor(() => expect(api.calls).toHaveLength(1));
}

describe("ExampleGate", () => {
  it("offers the way in once the open areas have been read, and not before", async () => {
    await show(FEATURE_KEYS);
    expect(await screen.findByText("offered")).toBeOnTheScreen();
  });

  it("offers nothing while its switch is off", async () => {
    await show(FEATURE_KEYS.filter((key) => key !== "exampleView"));
    expect(screen.getByText("not offered")).toBeOnTheScreen();
  });

  it("offers nothing in a build that has no Flump to ask", async () => {
    await render(<ThemeProvider scheme="light">{gate}</ThemeProvider>);
    expect(screen.getByText("not offered")).toBeOnTheScreen();
  });
});
