# Database roles

E36 slice H4. Today the backend connects to Postgres as one role that owns everything, so a bug or an injection in the app could change the schema, empty a table with `TRUNCATE`, or drop the `audit_events` guard triggers (SEC-F's own note in `AuditEventsAndConsents1794700000000.ts`). This runbook splits that into three roles. Only the owner runs it: it changes the staging database on Railway (the environment Railway calls "production").

Decisions: open (section 3, how migrations run after the split).

## 1. The roles

| Role             | Can                                                                                             | Cannot                                                                                                                                                                                             | Used by                                 |
| ---------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `flump_migrator` | Own every table, sequence and function in `public`; create and alter them                       | Nothing else beyond its own objects (no superuser, no new roles or databases)                                                                                                                      | Migrations                              |
| `flump_app`      | `SELECT`, `INSERT`, `UPDATE`, `DELETE` on rows; use sequences; run functions; read `migrations` | Create or alter anything, `TRUNCATE`, drop or disable triggers, `UPDATE` `audit_events`, write `migrations`. It can still delete audit rows through the SEC-F guard, as erasure and retention need | The running backend                     |
| `flump_readonly` | `SELECT` on every table and sequence                                                            | Write anything                                                                                                                                                                                     | Backups (`pg_dump`) and support queries |

The SQL is `scripts/ops/db-roles.sql`. It is idempotent, sets no passwords, and new tables made by `flump_migrator` get the right grants automatically (default privileges). `scripts/ops/db-roles.test.ts` checks each line of the table above against a real Postgres in CI.

## 2. Before you start

- Run the backup drill first (`backup-restore.md`), and take a fresh backup with `BACKUP_LABEL=pre-roles`.
- Have the admin connection string for the database (the Railway Postgres service's own `DATABASE_URL`). The script needs a superuser. Whether Railway's default user is one is **[U]**: if it is not, the script fails in its single transaction and changes nothing.
- Pick a quiet time. Steps 4 to 6 restart the backend.

## 3. Open decision: how migrations run afterwards

Today the backend runs pending migrations on boot. Under `flump_app` it no longer can, so migrations need their own credential. Options:

| Option                                         | How                                                                                                                                                                                  | Trade-off                                                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Boot runs migrations on a second connection | The backend reads a `MIGRATION_DATABASE_URL` (as `flump_migrator`) only for the migration step at boot, then serves on `DATABASE_URL` (as `flump_app`). Needs a small backend change | No Railway or image changes. The migrator credential sits in the backend's variables, so it stops injection and app bugs but not someone who can run code on the server |
| B. Railway pre-deploy command                  | `preDeployCommand` in `apps/backend/railway.json` runs the migrations before the new deploy starts, with the migrator URL                                                            | Same credential exposure as A. The image ships `dist` only, so it needs a compiled migration entry point **[U]**                                                        |
| C. Owner runs migrations by hand               | Before merging a PR with a migration, run `migration:run` from your Mac as `flump_migrator`                                                                                          | Best separation. Every migration PR waits on you, and a deploy that goes out first fails its health check until you run it                                              |

Recommendation: **A**. It keeps deploys automatic and still closes the main risk. Until it is built, use C.

Whichever option runs migrations needs `NAME_ENCRYPTION_MODE` and `NAME_ENCRYPTION_KEYS` in its environment once name encryption is on (E36 H4): `EncryptNames1795770100000` and the deploy 2 constraint migration resolve the key themselves, since a separate migration step skips the backend's env check. The backfill is staged in `apps/backend/src/staged-migrations/` until deploy 1; once moved in, it fails before touching a row when the key is missing or the mode is unset.

## 4. Steps (owner)

1. Run the script against the staging database:
   `psql "<admin url>" -v ON_ERROR_STOP=1 -1 -f scripts/ops/db-roles.sql`
2. Set a password for each role, typed at the prompt so it never lands in shell history: in `psql "<admin url>"`, run `\password flump_migrator`, then `\password flump_app`, then `\password flump_readonly`. Use 32 or more random characters each and keep them in your password manager.
3. Check the app role from your Mac: `psql "<url as flump_app>" -c "SELECT count(*) FROM migrations"` works, and `-c "CREATE TABLE x (i int)"` answers "permission denied for schema public".
4. Set up migrations for the option chosen in section 3 (for C: no variable needed).
5. On the backend service set `DB_MIGRATIONS_RUN=false` and change `DATABASE_URL` to the `flump_app` connection string (same host, port, database and TLS options; only the user and password change). Redeploy.
6. Confirm: `/health/ready` is 200, `bash scripts/ops/smoke.sh production` passes, sign in, add and delete an account, and Sentry stays quiet for 30 minutes.
7. Point the nightly backup cron service's database variable at the `flump_readonly` connection string (`backup-restore.md` section 1), and run one backup by hand to confirm it. Restores still run as an admin into a scratch database.
8. Note the change in `deploy-log.md`.

## 5. Rollback

Nothing in the script deletes data, and the admin user keeps full rights over every object.

1. On the backend service, set `DATABASE_URL` back to the admin connection string and remove `DB_MIGRATIONS_RUN`. Redeploy. The app is back as it was, including boot migrations.
2. Optional, to remove the roles entirely, in `psql "<admin url>"`: `REASSIGN OWNED BY flump_migrator TO <admin user>;`, then `DROP OWNED BY flump_migrator; DROP OWNED BY flump_app; DROP OWNED BY flump_readonly;`, then `DROP ROLE` for each of the three. Leaving the unused roles in place does no harm.

## 6. Later

- Every new table must be created by `flump_migrator`. A migration run as the admin user would make a table the app cannot read: the fix is `ALTER TABLE <name> OWNER TO flump_migrator;` and running the script again.
- Row-level security per user is a separate, larger step and not part of this.
