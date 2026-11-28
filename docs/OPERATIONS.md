# Operations

## Health, logs and jobs

- `/api/health/live`: process responds. `/api/health/ready`: MongoDB ping with verified indexes and storage readiness; returns 503 if either fails. The AI status is configuration-only, with no billable probe. `/api/health` remains a compatibility endpoint for UI limits and provider capability.
- Collect JSON logs and correlate on the server-issued `X-Request-Id`. Look for `database.connection_failed`, `storage.delete_failed`, `jobs.dispatch_failed`, `jobs.attempt_uncommitted`, `ai.http_failure`, and `generation.failed`, and monitor age of `work.availableAt`/record status for backlogs. Set alerts for error rates, storage capacity, restarts, and provider quota or budget. No metrics exporter is bundled.
- File parsing, planning and rendering use Mongo-backed job fields on their existing records so acceptance and job persistence share a write. Each queue runs one job at a time per API process. Claims are atomic; a random attempt token fences final state changes and generated object names. Parsing also records a monotonically increasing revision on extracted content. An in-process wake-up and a two-second database polling loop dispatch due work. Unexpected commit/transport failures have bounded backoff; two claims are allowed. Recovering a process-killed attempt can take up to the 10-minute claim window. AI may be billed more than once across a crash; external work is at least once.
- In-flight work can finish during a graceful stop. After the 30-second shutdown ceiling, unfinished claims are recovered from MongoDB; stale exports stay unavailable until the current version is rendered. Malformed documents, invalid AI results, and permanently invalid renders are terminal and show a retry action. Interrupted legacy in-progress rows without job fields are marked failed with a retry hint when boot recovery can reach the database.

## Backup and restore

Use coordinated MongoDB and object backups. Pause writers and drain jobs, or use a platform snapshot mechanism that provides a consistent point across the database and object store. Keep backup archives encrypted and restrict access. For manual rehearsals, supply a credential-safe MongoDB tools config or URI in a disposable environment:

```sh
mongodump --uri "$SOURCE_URI" --archive=slideforge.archive.gz --gzip
mongorestore --uri "$RESTORE_URI" --archive=slideforge.archive.gz --gzip \
  --nsFrom='slideforge.*' --nsTo='slideforge_restore.*'
```

Restore storage prefixes alongside the matching database; on S3 restore to a dedicated bucket. Check document counts and required indexes, verify local object checksums and representative attachments, test owner-scoped downloads and reconnect the isolated API before approving cutover. Do not point a restore or cleanup command at the live database. Local rehearsal with MongoDB Database Tools 100.13.0 restored a disposable namespace, a user record with its unique email index, and two queued work records. Atlas snapshots/PITR and recovery of a production-sized object store remain environment-specific.

Use the procedures in [STORAGE.md](STORAGE.md) for failed/orphaned objects, and [AI_PROVIDERS.md](AI_PROVIDERS.md) for live provider checks. Keep OCR language assets available on your host or disable OCR explicitly where image extraction is not required.
