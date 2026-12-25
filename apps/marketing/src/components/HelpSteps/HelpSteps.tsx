import { helpPictureName } from "@flump/copy/help/article";
import type { HelpArticle, HelpWay } from "@flump/copy/help/article";
import { Button, SegmentedControl } from "@repo/ui";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import type { FC } from "react";
import { getAppUrl } from "../../utils/url";
import { HelpText } from "../HelpText/HelpText";
import { StepNumber } from "../StepRail/StepRail";
import {
  picture,
  pictureDark,
  pictureLight,
  pictureNote,
  stepBody,
  stepItem,
  stepList,
  stepText,
  ways,
} from "./HelpSteps.styles";

type HelpApp = "phone" | "web";

const APPS = [
  { value: "phone", label: "Phone" },
  { value: "web", label: "Web" },
] as const;

const StepPicture: FC<{ name: string; alt: string }> = ({ name, alt }) => {
  const shared = {
    decoding: "async",
    height: 750,
    loading: "lazy",
    width: 1280,
  } as const;
  return (
    <span className={picture}>
      <img
        {...shared}
        alt={alt}
        className={pictureLight}
        src={`/help-pictures/${name}-light.webp`}
      />
      <img {...shared} alt={alt} className={pictureDark} src={`/help-pictures/${name}-dark.webp`} />
    </span>
  );
};

const Steps: FC<{ article: HelpArticle; app: HelpApp; way: HelpWay }> = ({ article, app, way }) => (
  <>
    <ol className={stepList}>
      {way.steps.map((step, index) => {
        const alt = way.pictures?.[index + 1];
        return (
          <li className={stepItem} key={step}>
            <StepNumber value={index + 1} />
            <div className={stepBody}>
              <p className={stepText}>
                <HelpText text={step} />
              </p>
              {alt && <StepPicture alt={alt} name={helpPictureName(article, app, index + 1)} />}
            </div>
          </li>
        );
      })}
    </ol>
    {way.pictures && <p className={pictureNote}>The pictures show example figures.</p>}
  </>
);

export interface HelpStepsProps {
  article: HelpArticle;
}

export const HelpSteps: FC<HelpStepsProps> = ({ article }) => {
  const [app, setApp] = useState<HelpApp>(article.web ? "web" : "phone");
  const way = article[app];
  return (
    <>
      <div className={ways}>
        {app === "web" && article.web && (
          <Button asChild variant="primary">
            <a href={`${getAppUrl()}${article.web.open.path}`}>
              Open in Flump
              <ArrowUpRight aria-hidden="true" size={18} />
            </a>
          </Button>
        )}
        {article.web && article.phone && (
          <SegmentedControl
            hideLegend
            legend="Show the steps for"
            onValueChange={setApp}
            options={APPS}
            value={app}
          />
        )}
      </div>
      {way && <Steps app={app} article={article} way={way} />}
    </>
  );
};
