import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HumanCheck, PAGE_WITHIN_MS } from "./HumanCheck";

jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: View };
});

const PAGE = "https://app.test.invalid/sign-in/check";
/** What the web view was given, as the page inside it would use it. */
interface PageProps {
  onMessage(event: { nativeEvent: { url: string; data: string } }): void;
  onError(): void;
  onShouldStartLoadWithRequest(request: { url: string }): boolean;
}
function page(): PageProps {
  const { props } = screen.getByTestId("human-check-page", { includeHiddenElements: true });
  return {
    onMessage: props.onMessage,
    onError: props.onError,
    onShouldStartLoadWithRequest: props.onShouldStartLoadWithRequest,
  };
}
const opens = (url: string) => page().onShouldStartLoadWithRequest({ url });
const says = (message: unknown, url = PAGE) =>
  act(async () => page().onMessage({ nativeEvent: { url, data: JSON.stringify(message) } }));

async function show() {
  const onAnswer = jest.fn();
  const onAsking = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <HumanCheck onAnswer={onAnswer} onAsking={onAsking} url={PAGE} />
    </ThemeProvider>,
  );
  return { onAnswer, onAsking };
}

it("stays out of sight until Cloudflare needs the person", async () => {
  await show();
  expect(screen.queryByTestId("human-check")).toBeNull();
  await says({ state: "interactive" });
  expect(screen.getByTestId("human-check")).toBeOnTheScreen();
});

it("passes on an answer, a failure and an answer that grew too old", async () => {
  const { onAnswer, onAsking } = await show();
  await says({ state: "answered", token: "human" });
  expect(onAnswer).toHaveBeenLastCalledWith("human");
  await says({ state: "asking" });
  expect(onAsking).toHaveBeenCalledTimes(1);
  await says({ state: "failed" });
  expect(onAnswer).toHaveBeenLastCalledWith(null);
  await act(async () => page().onError());
  expect(onAnswer).toHaveBeenCalledTimes(3);
});

it("gives up on a page that never loads, not on one that is still working", async () => {
  jest.useFakeTimers();
  const silent = await show();
  await act(async () => jest.advanceTimersByTime(PAGE_WITHIN_MS));
  expect(silent.onAnswer).toHaveBeenCalledWith(null);
  await screen.unmount();
  const heard = await show();
  await says({ state: "asking" });
  await act(async () => jest.advanceTimersByTime(PAGE_WITHIN_MS));
  expect(heard.onAnswer).not.toHaveBeenCalled();
  jest.useRealTimers();
});

it("listens only to Flump's page, and only to what it knows", async () => {
  const { onAnswer } = await show();
  await says({ state: "answered", token: "human" }, "https://evil.test/");
  await says({ state: "answered" });
  await act(async () => page().onMessage({ nativeEvent: { url: PAGE, data: "{" } }));
  expect(onAnswer).not.toHaveBeenCalled();
});

it("opens Flump's page and Cloudflare's frame, and nothing else", async () => {
  await show();
  expect(opens(PAGE)).toBe(true);
  expect(opens("https://challenges.cloudflare.com/x")).toBe(true);
  expect(opens("https://challenges.cloudflare.com.evil.test/")).toBe(false);
  expect(opens("https://evil.test/")).toBe(false);
});
