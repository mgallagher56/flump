import { renderHook } from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { useSignedInStackOptions } from "./stackOptions";

const wrapper = ({ children }: { children: ReactNode }) => (
  <ThemeProvider scheme="light">{children}</ThemeProvider>
);

/** The header the signed-in stack draws for a More page. */
const headerFor = async (key: string) => {
  const { result } = await renderHook(() => useSignedInStackOptions(), { wrapper });
  return result.current.header({
    options: { title: "A page" },
    navigation: { goBack: () => {} },
    route: { key: `page-${key}`, name: "page/[key]", params: { key } },
    back: {},
  }) as ReactElement<{ titleAlwaysScrolls: boolean; routeKey: string }>;
};

describe("useSignedInStackOptions", () => {
  it("Mortgage estimates' title scrolls with its page at every text size; other pages keep the rule (S22)", async () => {
    const estimates = await headerFor("mortgage-estimates");
    expect(estimates.props.titleAlwaysScrolls).toBe(true);
    expect(estimates.props.routeKey).toBe("page-mortgage-estimates");
    const mortgage = await headerFor("mortgage");
    expect(mortgage.props.titleAlwaysScrolls).toBe(false);
  });
});
