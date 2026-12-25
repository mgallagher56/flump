import { VIEW_ACCESS_FORM } from "@flump/copy/viewAccess";
import { Button, Card, Heading, Text } from "@repo/ui";
import { useEffect, useRef } from "react";
import type { FC, ReactNode } from "react";
import { ViewedFigures } from "../ViewedFigures/ViewedFigures";
import type { ViewedFiguresProps } from "../ViewedFigures/ViewedFigures";
import { focused, preview, previewActions } from "./ViewAccessPreview.styles";

export interface ViewAccessPreviewProps extends Omit<ViewedFiguresProps, "titleAs"> {
  onBack: () => void;
  /** The page's next step, beside the way back. */
  children: ReactNode;
}

/** The figures exactly as the viewer's page draws them, before anybody is let in. */
export const ViewAccessPreview: FC<ViewAccessPreviewProps> = ({ onBack, children, ...shown }) => {
  const top = useRef<HTMLDivElement>(null);
  // It takes the form's place, so the reader starts at its heading.
  useEffect(() => top.current?.focus(), []);
  return (
    <div className={preview()} data-testid="view-access-preview" id="view-access-preview">
      <div className={focused()} ref={top} tabIndex={-1}>
        <Heading as="h1">{VIEW_ACCESS_FORM.previewTitle}</Heading>
        <Text color="secondary">{VIEW_ACCESS_FORM.previewNote}</Text>
      </div>
      <Card grain="standard">
        <ViewedFigures {...shown} titleAs="h2" />
      </Card>
      <div className={previewActions()}>
        <Button onClick={onBack} variant="outline">
          {VIEW_ACCESS_FORM.backToForm}
        </Button>
        {children}
      </div>
    </div>
  );
};
