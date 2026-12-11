# Runbook: receipts in object storage (Railway Buckets)

Owner: the repo owner. Code: `apps/backend/src/receipts/`. Receipt files live in an S3-compatible bucket as encrypted bytes (`encryptReceiptBytes`, receipt keyring). Postgres keeps only each file's opaque key, size, type and name.

Every step marked **Owner** needs the Railway dashboard and is a set of instructions only. No agent runs them.

Related: [`staging.md`](./staging.md) (environments and the variable matrix), [`first-deploy-pr368.md`](./first-deploy-pr368.md) (deploy and rollback).

## 1. One bucket per environment

- **Owner:** create one bucket in each Railway environment: one for staging and one for production. Never point two environments at the same bucket.
- Staging and production never share bucket credentials. Each backend service references its own environment's bucket, so Railway sets `AWS_ENDPOINT_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET_NAME`, `AWS_DEFAULT_REGION` and `AWS_S3_URL_STYLE` from that bucket only. Do not copy these variables by hand from one environment to another.
- If a credential is ever exposed or copied across environments, reset that bucket's credentials in Railway and redeploy the backend in that environment.
- `AWS_ENDPOINT_URL` must be `https` in production and on Railway: boot refuses anything else (`apps/backend/src/config/env.schema.ts`). Without the bucket variables, boot refuses there too.

## 2. Deletes must be real

A removed receipt, a deleted record and an erased account each delete the object (the queue in `receipt_object_deletions`, drained by `ReceiptCleanup`). That only removes the file if the bucket keeps no older copy.

- **Owner:** confirm object versioning is off on each bucket, for example with `aws s3api get-bucket-versioning --bucket <name> --endpoint-url <AWS_ENDPOINT_URL>` using that environment's credentials. An empty answer or `Suspended` with no old versions is fine.
- If versioning is on and cannot be turned off, add a lifecycle rule that expires noncurrent versions (and delete markers) after one day, and note it in the privacy record of processing.
- Repeat the check after any change to the bucket's settings.

## 3. Move the legacy receipts

Receipts stored before this change sit in `tax_records.receipt_data`. The move job copies each one into the bucket and clears the column. It is safe to run again.

1. Deploy the backend with the `ReceiptObjectStorage1797100000000` migration and the bucket variables set (section 1).
2. **Owner:** in the backend service's shell for that environment, run a dry run first: `bun dist/scripts/receipts-to-object-storage.js --dry-run`. It prints counts and record ids only.
3. Run it for real without `--dry-run`. Look at `moved`, `bytes`, `changed_meanwhile` and `unreadable`.
4. A run that stops with "reservation was no longer there to claim" met the clean-up mid-save. Nothing was lost: run it again.
5. Unreadable record ids are left as they were (the receipt route already answers 404 for them). Look at them by id; never copy receipt data out.
6. Run staging first, then production. Log the counts in [`deploy-log.md`](./deploy-log.md).

## 4. Local development

Without bucket variables, the backend writes encrypted receipt files to `RECEIPT_STORAGE_DIR`, or `~/.flump/receipts-dev` by default. Never the shared temp folder.
