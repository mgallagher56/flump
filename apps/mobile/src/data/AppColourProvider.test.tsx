import { appColours } from "@flump/tokens/app-colours";
import { dark, light } from "@flump/tokens/native";
import { ownColourValues } from "@flump/tokens/own-colour";
import { render, screen } from "@testing-library/react-native";
import { Text } from "../components/Text/Text";
import { ThemeProvider, useTheme } from "../theme/ThemeProvider/ThemeProvider";
import { AppColourProvider } from "./AppColourProvider";
import { fakeApi, testQueryClient, withApi } from "./fakeApi";
import { queryKeys } from "./queryKeys";

function Shown() {
  const { colors } = useTheme();
  return <Text>{[colors.primary, colors["surface.hero"], colors["chart.primary"]].join(" ")}</Text>;
}

const show = async (profile: unknown, scheme: "light" | "dark" = "light") => {
  const queryClient = testQueryClient();
  if (profile) {
    queryClient.setQueryData(queryKeys.userProfile(), profile);
  }
  const { ui } = withApi(
    <ThemeProvider scheme={scheme}>
      <AppColourProvider>
        <Shown />
      </AppColourProvider>
    </ThemeProvider>,
    fakeApi({}).client,
    queryClient,
  );
  await render(ui);
};
const own = ({ colors }: typeof light) =>
  [colors.primary, colors["surface.hero"], colors["chart.primary"]].join(" ");

describe("AppColourProvider", () => {
  it("draws the picked colour with Plus, and leaves the charts alone", async () => {
    await show({ plusLook: true, appColour: "rose" });
    const { primary, hero } = appColours.rose.light;
    expect(screen.getByText(`${primary} ${hero} ${light.colors["chart.primary"]}`)).toBeTruthy();
  });

  it("does the same in dark", async () => {
    await show({ plusLook: true, appColour: "rose" }, "dark");
    expect(screen.getByText(new RegExp(`^${appColours.rose.dark.primary} `))).toBeTruthy();
  });

  it("draws a colour of the person's own", async () => {
    await show({ plusLook: true, appColour: "#d5a0d8" });
    const { primary, hero } = ownColourValues("#d5a0d8").light;
    expect(screen.getByText(`${primary} ${hero} ${light.colors["chart.primary"]}`)).toBeTruthy();
  });

  it.each([
    ["nobody is signed in", undefined],
    ["Plus has ended", { plusLook: false, appColour: "rose" }],
    ["an older server says nothing of it", {}],
    ["the colour is one this app does not know", { plusLook: true, appColour: "gold" }],
  ])("is mint when %s", async (_when, profile) => {
    await show(profile);
    expect(screen.getByText(own(light))).toBeTruthy();
    expect(own(light)).not.toBe(own(dark));
  });
});
