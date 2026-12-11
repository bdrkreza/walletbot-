/**
 * The push services browsers use (Chrome/Edge/Samsung via FCM, Firefox, Windows, Safari). A
 * subscription to any other address is refused, so the nightly job, which runs with full rights,
 * never sends requests to an address a user made up. The same list is in the database function
 * claim_push_subscription (migration 20261212110000).
 */
const PUSH_ENDPOINT =
  /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com|web\.push\.apple\.com)\//;

export const isPushEndpoint = (endpoint: unknown): endpoint is string =>
  typeof endpoint === "string" && endpoint.length <= 1000 && PUSH_ENDPOINT.test(endpoint);
