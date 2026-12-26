# Layers: base, money and product

The detail behind section 21 of [`AGENTS.md`](../../AGENTS.md). Flump is the first product in this repo. A second one, about money or not, should be able to use the parts below it without copying them. The owner asked for this on 23 December 2026 ([the decision](../audit/plans/decisions/2026-12-23-reusable-base.md)).

## The three layers

| Layer     | What goes in it                                                                                     | May import  |
| --------- | --------------------------------------------------------------------------------------------------- | ----------- |
| `base`    | What any product needs: sign-in, security, billing, email, components, icons, tokens, error reports | base        |
| `money`   | Finance parts any money product could use: the engine, the server's money modules, the calculators  | money, base |
| `product` | Flump itself: its pages, wording, brand and legal text, and the files that list its parts           | anything    |

A test for a new piece: would a task manager want it? Then it is `base`. Would a bookkeeping app want it? Then it is `money`. Otherwise it is `product`, which is the usual answer for a page.

## The labels

`scripts/lib/layer-map.ts` gives each folder its layer, and the longest matching path wins. A file may differ from its folder: `privacy/` is base, and the export's notes inside it are product. Each feature describes its own tables in a `user-data.ts` file, and `apps/backend/src/product/` lists them for the shared deletion, export and reset. How long rows are kept works the same way, in `retention-policies.ts`. A label says what the code is for, even where its imports do not fit yet.

A new folder directly under one of the `LABELLED_PARENTS`, a new entity and a new contract domain each need a label. Anything else takes the label of the folder it is in, so a new page or a new phone component needs nothing. A phone component that any app could use is worth labelling `base`, and so is a new web hook, service or helper that is plainly plumbing.

Relabelling a file can raise a count although no import changed, because its imports now point up. That is still a raise: ask for the section 15 sign-off and say in the pull request that only the label moved.

## The check

`bun scripts/check-layers.ts` runs in `check:laws` and fails on a missing or dead label, and on a rise in either of these:

- **Imports that point up** (`scripts/layer-imports-baseline.json`). `--list` names each one. Imports are followed through barrels and packages to the file that defines the name. Tests, stories, fixtures, migrations, generated files and the tools' own `*.config.ts` at the top of a package are left out.
- **Words shared code may not use** (`scripts/layer-words-baseline.json`). In base: the product's name, a typed pound or `GBP`, `en-GB`, `Europe/London` and `HMRC`. In money: the product's name. Comments and the `@flump/` package scope do not count.

Both baselines hold what was there on 23 December 2026 and may only shrink. When a change removes some, run `bun scripts/check-layers.ts --write-baseline` and commit the result. Raising one falls under section 15.

## When the check stops you

- **UK dates.** Import `getUkCalendarDate` and the rest of the London clock from `@flump/format`, which is base, not from the finance engine.
- **The product's name or address, a cookie, a storage key or a header.** Read it from `@flump/product` (`packages/product`): `${PRODUCT.name}` in a sentence, `PRODUCT.origins.app` in a link, `COOKIES.signIn`. Any layer may import it. It is the one shared folder that may name the product, so a new product replaces its files. It holds plain values only.
- **Pass it in.** Base code that needs a product's value takes it as a parameter, a prop or a setting.
- **Register it.** Base code that needs to know each feature is given a list by the product, as `ChangeHandlersModule.forRoot` is. What a product holds on a person (its tables, the notes in the export, what an erasure does besides deleting rows) is given to `UserDataModule.forRoot`.
- **Move it.** A helper in a product folder that shared code wants is often shared code itself: move it, or label the file.

## A product's server

`PlatformModule.forRoot` (`apps/backend/src/platform.module.ts`) is the server every product starts from: sign-in, the request checks, payments, deletion, the export, emails, feedback and switches. A product's root module imports it first, hands it the product's own lists, and adds its own modules. Flump's is `app.module.ts`.

The person's row is one table, `user_profiles`. Its shared columns (names, country, currency, set-up and last active day) are `PersonColumns` in `apps/backend/src/entities/person.columns.ts`, and a new piece of shared code reads only those. Each product declares one entity on that table that extends it: Flump's `UserProfile` adds income, tax and choices, and the sample's `Person` adds nothing.

These lists hold the shared server's own part, and a product adds its own to each: `BASE_ENTITIES` (tables), `PLATFORM_USER_DATA` and `PLATFORM_RETENTION` (what is erased, and when rows are cleaned up), and `PLATFORM_ROUTES` (routes, so their requests are checked). The server refuses to start when one of the last three is left out, when its request checks would miss one of the product's routes, or when a table is missing from the export. `postgresConnection` gives a product its database connection, with TLS and the time limits.

`apps/backend/sample/` is a second product, a task list, built that way. It is labelled `base`, so it can import nothing of Flump's, and its test signs in, exports and erases over a real database. When it fails, base code has started to need Flump: fix the base code, not the sample. Its `README.md` says what it cannot catch yet.

## What stays as it is

The labels that derive keys in `apps/backend/src/security`, the live cookie and storage names and the Stripe lookup keys contain the product's name. Never rename them: saved data stops opening, or people are signed out. The `@flump/` package scope stays too.
