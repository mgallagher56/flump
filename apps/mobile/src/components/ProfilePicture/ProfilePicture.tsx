import { PROFILE_PICTURE } from "@flump/copy/settings";
import { resolveUserInitials } from "@flump/format";
import { useMemo, useState } from "react";
import { Image, View } from "react-native";
import { profileFullName } from "../../data/profile";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles, PICTURE_SIZE } from "./ProfilePicture.styles";

export interface ProfilePictureProps {
  picture: string | null;
  firstName: string | null;
  lastName: string | null;
  email?: string | null;
  /** Points across. */
  size?: number;
  testID?: string;
}

const HELD_IN_PROFILE = "data:image/";

/** Whether `picture` is one the app can draw: a picture held in the profile, never a web address. */
export const isShownPicture = (picture: string | null | undefined): picture is string =>
  picture?.startsWith(HELD_IN_PROFILE) === true;

export function ProfilePicture({
  picture,
  firstName,
  lastName,
  email = null,
  size = PICTURE_SIZE,
  testID = "profile-picture",
}: ProfilePictureProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme, size), [theme, size]);
  const [failed, setFailed] = useState<string | null>(null);
  const shown = isShownPicture(picture) && picture !== failed ? picture : null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={profileFullName({ firstName, lastName }) ?? PROFILE_PICTURE.title}
      style={styles.circle}
      testID={testID}
    >
      {shown ? (
        <Image
          source={{ uri: shown }}
          accessibilityIgnoresInvertColors
          resizeMode="cover"
          style={styles.image}
          onError={() => setFailed(shown)}
          testID={`${testID}-image`}
        />
      ) : (
        <Text
          {...(size < PICTURE_SIZE
            ? {
                textStyle: "label.sm",
                maxTextScale: 1,
                numberOfLines: 1,
                adjustsFontSizeToFit: true,
              }
            : { textStyle: "heading.md" })}
          style={styles.initials}
        >
          {resolveUserInitials({ firstName, lastName, user: { email } })}
        </Text>
      )}
    </View>
  );
}
