import type { ViewAccessDto } from "@flump/api-contract";
import {
  accessEnds,
  seesList,
  VIEW_ACCESS_FORM,
  VIEW_ACCESS_LINK,
  VIEW_ACCESS_SETTINGS,
} from "@flump/copy/viewAccess";
import { Button, Card, Heading, Text } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { LinkToCopy } from "~/features/invites/components/LinkToCopy/LinkToCopy";
import { VIEW_ACCESS_SETTINGS_PATH } from "../../viewAccess";
import { focused } from "../ViewAccessPreview/ViewAccessPreview.styles";
import { shown, sees } from "./ViewAccessLinkShown.styles";

export interface ViewAccessLinkShownProps {
  /** The access just given. */
  access: Pick<ViewAccessDto, "email" | "parts" | "taxYears" | "endsOn" | "linkExpiresAt">;
  /** Shown here once: it is not stored and cannot be shown again. */
  link: string;
}

/** The link just made, who can open it and until when, and that the person sends it themselves. */
export const ViewAccessLinkShown: FC<ViewAccessLinkShownProps> = ({ access, link }) => {
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => top.current?.focus(), []);
  return (
    <div className={shown()} data-testid="view-access-link" id="view-access-link">
      <div className={focused()} ref={top} tabIndex={-1}>
        <Heading as="h1">{VIEW_ACCESS_LINK.title}</Heading>
        <Text>{VIEW_ACCESS_LINK.send}</Text>
      </div>
      <Card className={shown()} grain="standard">
        <LinkToCopy label={VIEW_ACCESS_LINK.label} link={link} />
        <Text>{VIEW_ACCESS_LINK.worksOnce}</Text>
        {access.linkExpiresAt === null ? null : (
          <Text tabular>
            {VIEW_ACCESS_LINK.works(
              access.email ?? VIEW_ACCESS_SETTINGS.noAddress,
              access.linkExpiresAt,
            )}
          </Text>
        )}
        <Text>{VIEW_ACCESS_LINK.once}</Text>
      </Card>
      <div>
        <Text>{VIEW_ACCESS_SETTINGS.sees}</Text>
        <ul className={sees()}>
          {seesList(access).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <Text color="secondary" tabular>
          {accessEnds(access.endsOn)}
        </Text>
      </div>
      <Button asChild variant="outline">
        <Link to={VIEW_ACCESS_SETTINGS_PATH}>{VIEW_ACCESS_FORM.toSettings}</Link>
      </Button>
    </div>
  );
};
