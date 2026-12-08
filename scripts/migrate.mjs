// Applies new SQL files from supabase/migrations to the database in SUPABASE_DB_URL.
// Already-applied files are skipped (Supabase records them in supabase_migrations.schema_migrations).
//
//   npm run db:migrate            apply new migrations
//   npm run db:migrate -- --dry   show what would be applied, change nothing
//   add -- --yes                  to skip the CLI's confirmation prompt
//   npm run db:baseline           once, for a database set up by hand in the SQL Editor:
//                                 marks the migrations that already ran there as applied
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

// Migrations that were run by hand before this script existed.
const BASELINE = ["20261201000000", "20261201000100"];

function loadEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

loadEnvLocal();
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error(
    "SUPABASE_DB_URL is not set. Add it to .env.local:\n" +
      "Supabase Dashboard > Connect > Session pooler > URI (put your database password in it).",
  );
  process.exit(1);
}

// The Supabase CLI from devDependencies (npm i -D supabase), run with this same Node and no
// shell, so the URL needs no quoting whatever characters the password has.
const cli = "node_modules/supabase/dist/supabase.js";
if (!existsSync(cli)) {
  console.error("Supabase CLI not found. Install it once: npm i -D supabase");
  process.exit(1);
}

const argv = process.argv.slice(2);
// The CLI asks before changing a hosted database; --yes answers for it.
const yes = argv.includes("--yes") ? ["--yes"] : [];

function supabase(args) {
  const res = spawnSync(process.execPath, [cli, ...args, `--remote=${url}`, ...yes], { stdio: "inherit" });
  if (res.error) console.error(res.error.message);
  return res.status ?? 1;
}

let status;
if (argv.includes("--baseline")) {
  for (const version of BASELINE) {
    status = supabase(["migration", "repair", "--status", "applied", version]);
    if (status !== 0) break;
  }
} else {
  status = supabase(["db", "push", ...(argv.includes("--dry") ? ["--dry-run"] : [])]);
}
process.exit(status);
