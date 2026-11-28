# Private storage

| Setting | Local | S3-compatible |
| --- | --- | --- |
| `STORAGE_PROVIDER` | `local` (default) | `s3` |
| `UPLOAD_STORAGE_PATH` | Durable volume for `uploads/` and `generated/`, plus `tmp/` | Private writable staging volume for `tmp/` |
| `STORAGE_BUCKET`, `STORAGE_REGION` | Unused | Existing private bucket and signing region |
| `STORAGE_ENDPOINT` | Unused | Optional HTTPS endpoint, path-style for compatible servers; omit for AWS |
| `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` | Unused | Server-only credentials for this bucket |

Use block-public-access controls and encryption at rest. Never grant public object reads, use an object CDN, or serve `UPLOAD_STORAGE_PATH` statically. Grant only the bucket/object permissions needed for `HeadBucket`, `GetObject`, `PutObject`, and `DeleteObject`; the reconciliation identity also needs prefix-scoped listing. Readiness checks the staging path and bucket access; confirm actual read/write/delete permissions in staging. The server validates storage keys, limits materialized reads and keeps file paths and object keys out of public records. Downloads use the cookie-authenticated owner route with attachment and no-store headers; the client never receives storage credentials or signed URLs.

Local object writes publish by same-volume rename. S3 upload bodies are streamed from disk and source files are materialized to unique staging paths only while a parser needs them. Generated artifacts have immutable attempt-specific keys. The database publishes the selected object only after rendering and validation succeed. An ambiguous write or failed best-effort deletion can leave an unreferenced object.

### Deleted-project retention

Deleting a project removes its MongoDB project record immediately. The owner and other users can no longer access that project's uploads, extracted content, presentations or PPTX through the API. The account and its other projects are unaffected. The request does not synchronously remove child records, source files, exports or staging files.

From `server/`, `npm run storage:cleanup` reports candidates. `npm run storage:cleanup -- --apply` removes them. The cleanup removes uploaded-file records, normalized documents, presentations (including plans, notes and job state), and legacy slides whose project is gone. It also removes eligible uploaded sources, generated PPTX files, and abandoned staging/materialization files. Only records or objects with an update/modification time at least 24 hours old are eligible; a linked object waits if its record is still guarded by this cutoff. The cutoff is based on each item, not on the time the project was deleted. Staging files have no project association and age out independently. Records and objects belonging to active projects are preserved.

Production must schedule a daily maintenance window for a dry run followed by `--apply`, with all writers stopped, and alert on failures. Run it against the database and storage together and on each staging volume. Run it again after a partial failure; removing records first lets a subsequent run find leftover objects. Never run against mismatched database/storage, during restore, or during a migration. Keep backups and noncurrent S3 versions under an explicit infrastructure retention policy; app-level cleanup cannot erase those copies.

Switching drivers does not move existing bytes. Freeze writes, copy both prefixes with identical keys, verify the manifest and representative reads, then switch configuration; keep the original until verified. For S3 versioned buckets, noncurrent versions and delete markers are governed by bucket lifecycle/retention and are not erased by the app.
