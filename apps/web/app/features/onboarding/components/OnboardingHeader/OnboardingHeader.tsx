import { HEADER } from "@flump/copy/onboarding";
import { Button, Heading, HomeLogo, Text } from "@repo/ui";
import type { FC } from "react";
import { renderHomeLogoMarkLink } from "~/components/navigation/renderHomeLogoLink";
import { onboardingHeaderRecipe } from "./OnboardingHeader.styles";

export interface OnboardingHeaderProps {
  /** Shows "Save and exit", which keeps the answers given so far and leaves setup. */
  onSaveAndExit?: () => void;
  /** True while "Save and exit" is saving. */
  isSaving?: boolean;
  /** `page` sets the page-title display size from md up while staying >= step headings on phones. */
  size?: "compact" | "page";
}

/** The focused setup shell's header: logo, title and "Save and exit". No app navigation. */
export const OnboardingHeader: FC<OnboardingHeaderProps> = ({
  onSaveAndExit,
  isSaving = false,
  size = "compact",
}) => {
  const classes = onboardingHeaderRecipe({ size });
  return (
    <header className={classes.root}>
      <HomeLogo renderLink={renderHomeLogoMarkLink} />
      <div className={classes.text}>
        <Heading as="h1" className={classes.title} size="md">
          {HEADER.title}
        </Heading>
        <Text className={classes.lead} color="secondary" textStyle="body.sm">
          {HEADER.lead}
        </Text>
      </div>
      {onSaveAndExit ? (
        <Button
          className={classes.exit}
          onClick={onSaveAndExit}
          pending={isSaving}
          size="sm"
          type="button"
          variant="outline"
        >
          {isSaving ? HEADER.saving : HEADER.saveAndExit}
        </Button>
      ) : null}
    </header>
  );
};
