import { FEATURE_KEYS } from "@flump/api-contract";
import { render, screen, userEvent } from "@testing-library/react-native";
import { useSession } from "../../auth/SessionProvider";
import { Button } from "../../components/Button/Button";
import { Text } from "../../components/Text/Text";
import { useProfile } from "../../data/profile";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import { fakeApp } from "../../testing/fakeAppSession";
import {
  SectionOpenProvider,
  useRememberedOpen,
} from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ExampleShell } from "./ExampleShell";

function Page() {
  const app = useSession();
  const profile = useProfile({ enabled: true }).data;
  const [open, setOpen] = useRememberedOpen("section", false);
  return (
    <>
      <Text testID="status">{app?.state.status}</Text>
      <Text testID="salary">{String(profile?.annualSalary)}</Text>
      <Button label={open ? "Close" : "Open"} onPress={() => setOpen(!open)} />
    </>
  );
}

it("gives the pages a session and figures of its own, and remembers nothing on the phone", async () => {
  const real = fakeApp({ status: "signedOut", notice: null });
  const kept = memorySectionOpenStore();
  await render(
    <ThemeProvider scheme="light">
      <SectionOpenProvider store={kept}>
        <ExampleShell
          app={real.app}
          offered={["renting"]}
          open={FEATURE_KEYS}
          first="renting"
          onCreateAccount={jest.fn()}
          onLeave={jest.fn()}
          onBack={jest.fn()}
        >
          <Page />
        </ExampleShell>
      </SectionOpenProvider>
    </ThemeProvider>,
  );
  expect(screen.getByTestId("status")).toHaveTextContent("signedIn");
  expect(await screen.findByText("30000")).toBeOnTheScreen();
  expect(real.session.getState().status).toBe("signedOut");
  await userEvent.setup().press(screen.getByRole("button", { name: "Open" }));
  expect(screen.getByRole("button", { name: "Close" })).toBeOnTheScreen();
  expect(kept.read("section")).toBeUndefined();
});
