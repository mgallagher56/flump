import { EXAMPLE_BAR } from "@flump/copy/example";
import { ButtonLink } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { roomForBar, useShellRoom } from "../../hooks/useShellRoom";
import {
  exampleBar,
  exampleBarAction,
  exampleBarInner,
  exampleBarTitle,
  exampleBarWords,
} from "./ExampleBar.styles";

/**
 * Over every page while somebody looks around with an example (owner, 24 December 2026). It cannot
 * be closed, so no figure is ever on screen without it.
 */
export const ExampleBar: FC = () => (
  <section aria-label={EXAMPLE_BAR.title} className={exampleBar()} data-testid="example-bar">
    <div className={exampleBarInner()} ref={useShellRoom<HTMLDivElement>(roomForBar)}>
      <p className={exampleBarWords()}>
        <span className={exampleBarTitle()}>{EXAMPLE_BAR.title}</span>
        <span>{EXAMPLE_BAR.note}</span>
      </p>
      <ButtonLink asChild className={exampleBarAction()} size="sm" variant="secondary">
        <Link to="/signup">{EXAMPLE_BAR.createAccount}</Link>
      </ButtonLink>
    </div>
  </section>
);
