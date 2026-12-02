/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): every document picture the app
 * shows, at the two sizes it is drawn (280px for small, 320px for medium), in light and dark, for
 * the spacing pass on illustration cards (owner, 2 Dec 2026).
 */
import { type DocumentScene, documentDefinitions, Illustration } from "@repo/ui";
import type { MetaFunction } from "react-router";

export const meta: MetaFunction = () => [{ title: "Pictures | Flump" }];

/** Where each picture appears in the prototype. */
const WHERE: Record<DocumentScene, string> = {
  "empty-accounts": "Empty Accounts; invite, join household and sign-in error pages",
  "empty-goals": "Empty goals",
  "empty-savings": "Empty Savings",
  "empty-debt": "Empty Debt",
  "empty-pension": "Empty Pension",
  "check-in": "Monthly check-in, first step",
  "check-in-done": "Monthly check-in, finished",
  onboarding: "Terms screen after sign-up; onboarding last step; empty account history",
  "not-found": "Marketing site's not-found page",
  "not-found-app": "The app's not-found page",
  "feature-accounts": "Marketing feature tile",
  "feature-budget": "Onboarding step 2",
  "feature-pay": "Onboarding step 1",
  "feature-savings-pension": "Onboarding step 3",
  "feature-debt": "Marketing feature tile",
  "feature-ai-connection": "Marketing feature tile",
  security: "Marketing security card",
};

const SCENES = Object.keys(documentDefinitions) as DocumentScene[];

export default function PrototypePictures() {
  return (
    <div className="proto-sheet">
      <h1>Pictures</h1>
      <p className="proto-index__lead">
        Every document picture, {SCENES.length} in all, at 280px (small) and 320px (medium), in
        light and dark.
      </p>
      {SCENES.map((scene) => (
        <section
          aria-labelledby={`p-${scene}`}
          className="proto-sheet__option"
          data-proto-picture={scene}
          key={scene}
        >
          <h2 id={`p-${scene}`}>{documentDefinitions[scene].subject}</h2>
          <p className="proto-index__note">
            <code>{scene}</code>: {WHERE[scene]}
          </p>
          <div className="proto-sheet__panels">
            {[false, true].map((dark) => (
              <div
                className={`proto-sheet__panel${dark ? " dark" : ""}`}
                data-theme={dark ? "dark" : undefined}
                key={String(dark)}
              >
                <p className="proto-sheet__panel-title">
                  {dark ? "Dark (Midnight)" : "Light (mint)"}
                </p>
                <div className="proto-pictures__row">
                  {(["sm", "md"] as const).map((size) => (
                    <div className="proto-pictures__cell" data-size={size} key={size}>
                      <Illustration scene={scene} size={size} variant="document" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
