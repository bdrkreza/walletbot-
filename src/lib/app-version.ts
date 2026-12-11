/**
 * The version this copy of the app was built as. `version` comes from package.json (raise it for
 * a release users should notice); `build` changes with every deploy (the commit), and is what an
 * open app compares with the server's to know an update is out (components/UpdateNotice).
 */
export const APP_VERSION = process.env.APP_VERSION ?? "0.0.0";
export const APP_BUILD = process.env.APP_BUILD ?? "dev";

/** "v0.1.0", as shown on the account page (the build id stays internal). */
export const versionLabel = () => `v${APP_VERSION}`;
