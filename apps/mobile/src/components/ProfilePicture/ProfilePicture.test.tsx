import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ProfilePicture } from "./ProfilePicture";
import type { ProfilePictureProps } from "./ProfilePicture";
import { profilePictureStates } from "./ProfilePicture.states";

const tree = (props: ProfilePictureProps) => (
  <ThemeProvider scheme="light">
    <ProfilePicture {...props} />
  </ThemeProvider>
);
const image = () => screen.queryByTestId("profile-picture-image");

describe("ProfilePicture", () => {
  it("draws the picture, named for the person", async () => {
    await render(tree(profilePictureStates.picture));
    expect(image()?.props.source).toEqual({ uri: profilePictureStates.picture.picture });
    expect(screen.getByRole("image", { name: "Sam Taylor" })).toBeOnTheScreen();
    expect(screen.queryByText("ST")).toBeNull();
  });

  it("with no picture draws the initials: the name's, else the email's, else U", async () => {
    await render(tree(profilePictureStates.initials));
    expect(screen.getByText("ST")).toBeOnTheScreen();
    await screen.rerender(tree({ ...profilePictureStates.noName, email: "ada.byron@site.test" }));
    expect(screen.getByText("AB")).toBeOnTheScreen();
    await screen.rerender(tree(profilePictureStates.noName));
    expect(screen.getByText("U")).toBeOnTheScreen();
    expect(screen.getByRole("image", { name: "Profile picture" })).toBeOnTheScreen();
  });

  it("a picture that cannot be drawn gives the initials until another one comes", async () => {
    const { picture } = profilePictureStates;
    await render(tree(picture));
    await fireEvent(screen.getByTestId("profile-picture-image"), "error");
    expect(screen.getByText("ST")).toBeOnTheScreen();
    await screen.rerender(tree({ ...picture, picture: "data:image/jpeg;base64,YWJj" }));
    expect(image()?.props.source).toEqual({ uri: "data:image/jpeg;base64,YWJj" });
  });

  it("never fetches a picture from an address, which the phone would keep unsealed", async () => {
    await render(tree({ ...profilePictureStates.initials, picture: "https://site.test/me.jpg" }));
    expect(image()).toBeNull();
    expect(screen.getByText("ST")).toBeOnTheScreen();
  });

  it("small, keeps the initials on one line inside the circle at any text size", async () => {
    await render(tree({ ...profilePictureStates.initials, size: 24 }));
    expect(screen.getByText("ST").props).toMatchObject({
      adjustsFontSizeToFit: true,
      maxFontSizeMultiplier: 1,
      numberOfLines: 1,
    });
  });

  it.each(["initials", "noName"] as const)("%s holds at 200%% text", async (state) => {
    await expectHoldsAtDoubleText(<ProfilePicture {...profilePictureStates[state]} />);
  });
});
