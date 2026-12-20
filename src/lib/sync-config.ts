/**
 * Shared by the server (the nightly cron) and the phone's copy of the data (lib/local-db): how
 * long a note of a deleted row is kept. A phone that last synced longer ago than this can't know
 * everything that was deleted since, so it throws its copy away and starts over.
 */
export const TOMBSTONE_DAYS = 60;
