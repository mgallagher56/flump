# Name encryption (E36 H4)

Field-level encryption of `accounts.name`, `account_goals.label`, `mcp_tokens.name` and the Group expenses text (`split_groups.name`, `split_people.name`, `split_costs.what`, `split_activity.what`, and the share link `split_links.token`) saved plans (`plans.name`, `plans.changes`) and a person's own first and last name (`user_profiles.first_name`, `user_profiles.last_name`, owner 25 December 2026) and the names of the people in a business (`businesses.owner_name`, `business_members.name`) (decision SD5, design `name-encryption-design.md` with its section 6 review fixes). Only the owner runs these steps: they change stored data on staging. The code is safe to deploy before any of this: with `NAME_ENCRYPTION_MODE` unset nothing is encrypted, decrypted or required.

Both data steps are staged in `apps/backend/src/staged-migrations/`, outside the folder boot runs, so merging the code changes no stored data and records no migration:

1. `EncryptNames1795770100000`, the backfill. Deploy 1 is its own PR that moves it into `src/migrations`, after the drill and the key below.
2. `NameCiphertextChecks1795780000000`, the CHECK constraints. Deploy 2 is a later PR that moves it in.

The API refuses a typed account name, goal label, AI connection name, plan name, first name or last name in the ciphertext format, so no stored plaintext looks like ciphertext.

Raw SQL is not seen by the entity subscriber, so every raw read of a protected column selects the row id with the value and decrypts with `readName` in app code. For profile names the one raw reader is the household partner name (`partnerFirstName` in `apps/backend/src/modules/household/household.service.ts`); everything else reads the profile through TypeORM with its id.

**Losing the key loses every name, and every backup taken after deploy 1 is useless without it.**

## Before deploy 1

1. Run a backup and a restore drill and log it in `drill-log.md` (the drill comes first: a lost key makes this irreversible).
2. Generate a key with `openssl rand -hex 32` and store it in the password manager, apart from the backup key, before anything is encrypted.
3. On every service that runs the backend or its migrations, set `NAME_ENCRYPTION_KEYS=1:<key>`. If the database role split is live (`database-roles.md`), the migration step needs it too.
4. Run the dry run against staging and note the counts (names, ids and keys are never printed):
   `DATABASE_URL=... bun run --cwd apps/backend name-encryption:dry-run`

## Deploy 1: write mode and the backfill

1. Merge the PR that moves `apps/backend/src/staged-migrations/EncryptNames1795770100000.ts` into `src/migrations`. In that move, give the file and its class a timestamp later than every migration that creates a protected column (the newest is `AddPlans1798685000000`): an empty database runs migrations in timestamp order, so with the old one the backfill would look for tables that do not exist yet. Do the same for the file in deploy 2.
2. Set `NAME_ENCRYPTION_MODE=write` (and the key) on every service that runs the backend or its migrations, then deploy. The migration always resolves the key first and refuses before changing anything when the key is missing, when the mode is unset, or when a stored value in the ciphertext format does not decrypt. Then it encrypts in batches of 500. A refused run records nothing, so it runs again on the next deploy once fixed.
3. Run the dry run with `--verify` (and `NAME_ENCRYPTION_KEYS` set): `plaintext=0` and `undecryptable=0` on every column.

## Deploy 2: strict mode and the CHECK constraints

After a quiet period, a separate PR moves `apps/backend/src/staged-migrations/NameCiphertextChecks1795780000000.ts` into `src/migrations`, declares the checks on the entities and makes the raw SQL test fixtures write through `writeName`. Set `NAME_ENCRYPTION_MODE=strict` and deploy it. The migration adds each check `NOT VALID`, sweeps any plaintext an older instance wrote during deploy 1's rollout, then validates.

## Rollback

- Before deploy 2: with the deploy 1 build still running and the mode still `write`, run `migration:revert` (it decrypts back, and refuses before changing anything if any ciphertext does not decrypt), then unset the mode and redeploy the earlier build. The earlier build does not contain the migration class, so revert first.
- After deploy 2: revert the constraint migration first, set the mode back to `write`, then as above.
- Last resort: restore the pre-deploy 1 backup.

## Not covered

Plaintext copies, of saved plans too, stay in `idempotency_keys.response_body` (24 hours) and `import_batches` (accepted limits, `docs/security/crypto-inventory.md`). A person's first and last name also stay with WorkOS, which a profile save updates, and an old `display_name` stays in `user_profiles.display_name` until its drop in a later release, then in `profile_column_drop_backfill` until the retention job removes it 30 days after that. The key sits in the backend's environment, so a compromised backend still reads names; the protection covers a leaked dump, a leaked backup and a read-only database role.
