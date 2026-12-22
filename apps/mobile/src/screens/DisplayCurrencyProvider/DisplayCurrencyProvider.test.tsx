import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { displayCurrency, setDisplayCurrency } from "@flump/format";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { CurrencyInput, parseMoneyInput } from "../../components/CurrencyInput/CurrencyInput";
import { Money } from "../../components/Money/Money";
import { queryKeys } from "../../data/queryKeys";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DisplayCurrencyProvider } from "./DisplayCurrencyProvider";

const noop = () => {};

const app = (client: QueryClient) => (
  <QueryClientProvider client={client}>
    <ThemeProvider scheme="light">
      <DisplayCurrencyProvider>
        <Money value={1234} testID="balance" />
        <CurrencyInput accessibilityLabel="Balance" value={null} onValueChange={noop} />
      </DisplayCurrencyProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

const clientWith = (currency?: string) => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  if (currency) {
    client.setQueryData(queryKeys.userProfile(), { currency });
  }
  return client;
};

describe("DisplayCurrencyProvider", () => {
  afterEach(() => setDisplayCurrency(null));

  it("writes pounds until the profile is known", async () => {
    await render(app(clientWith()));
    expect(screen.getByTestId("balance")).toHaveTextContent("£1,234");
  });

  it("writes every amount in the profile's currency", async () => {
    await render(app(clientWith("EUR")));
    expect(screen.getByTestId("balance")).toHaveTextContent("€1,234");
    expect(screen.getByText("€", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByText("£", { includeHiddenElements: true })).toBeNull();
    expect(parseMoneyInput("€1,204.50")).toBe(1204.5);
    expect(ACCOUNT_FORM.creditLimitHint).toContain("€0");
  });

  it("draws the amounts again when the person changes country", async () => {
    const client = clientWith("GBP");
    await render(app(client));
    await act(async () => {
      client.setQueryData(queryKeys.userProfile(), { currency: "EUR" });
    });
    await waitFor(() => expect(screen.getByTestId("balance")).toHaveTextContent("€1,234"));
  });

  it("goes back to pounds when the signed-in app closes", async () => {
    const view = await render(app(clientWith("EUR")));
    await view.unmount();
    expect(displayCurrency()).toBe("GBP");
  });
});
