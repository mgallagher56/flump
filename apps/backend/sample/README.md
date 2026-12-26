# The sample product

A task list on the shared server, to prove that another product can be built from it. It is never released: the build and the Docker image leave it out. It may import base code only (`docs/agents/layers.md`), so it stops compiling, or its test fails, when base code starts to need Flump. Two things it cannot catch yet: its test runs on Flump's migrations, so base code that reads a Flump table through raw SQL still passes, and it does not drive sign-in, checkout or the emails.

What a product writes for its server is here: its tables and routes (`tasks.ts`), a person's row (`person.ts`), what it holds on a person (`sample-user-data.ts`), who may come in (`sample-auth-gate.ts`) and the root module that hands them over (`sample.module.ts`).
